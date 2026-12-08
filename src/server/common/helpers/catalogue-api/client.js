import { withTraceId } from '@defra/hapi-tracing'

import { config } from '#/config/config.js'
import {
  CatalogueApiError,
  errorFromResponse,
  errorKinds,
  invalidResponseError
} from './errors.js'
import { readErrors } from './json-api.js'
import { checkAgainst, errorDocument } from './response-schemas.js'

/**
 * The one server-side client for the catalogue API (UD5): Node's `fetch`, a
 * timeout on every call, the user's own access token from their server-side
 * session, the JSON:API media type, CDP's request ID, and `If-Match` on
 * changes. It refuses to call without an access token and only ever calls
 * paths under /v1 on the configured backend.
 *
 * Calls go through the CDP proxy without any code here: CDP sets
 * NODE_USE_ENV_PROXY, HTTPS_PROXY and NO_PROXY, and Node 24's `fetch` follows
 * them (see the README's Proxy section).
 */

const jsonApiMediaType = 'application/vnd.api+json'
// Only /v1 and then segments of letters, numbers, underscores and hyphens: an
// identifier, a UUID, a reference code or a resource name. Nothing that can
// change the host, add a query or climb out of /v1
const apiPathPattern = /^\/v1(?:\/[A-Za-z0-9_-]+)+$/
const revisionTagPattern = /^"(\d{1,15})"$/
// The most of an answer the UI will read: 100 items a page is far below it, so
// a bigger answer is a fault, and one that must not fill the instance's memory
const bytesInMegabyte = 1024 * 1024
const maxResponseMegabytes = 5
const maxResponseBytes = maxResponseMegabytes * bytesInMegabyte

function refusal(kind, code, method) {
  return new CatalogueApiError({ kind, code, method })
}

function backendOrigin(method) {
  const address = config.get('backendApi.url')
  if (!address) {
    throw refusal(errorKinds.problem, 'CATALOGUE_API_NOT_CONFIGURED', method)
  }
  return address
}

function queryEntries(query) {
  if (query instanceof URLSearchParams) {
    return [...query.entries()]
  }

  return Object.entries(query ?? {}).filter(
    ([, value]) => value !== undefined && value !== null
  )
}

function buildUrl(path, query, method) {
  const origin = backendOrigin(method)
  if (!apiPathPattern.test(path)) {
    throw refusal(errorKinds.problem, 'CATALOGUE_API_INVALID_PATH', method)
  }

  const url = new URL(path, origin)
  url.search = new URLSearchParams(queryEntries(query)).toString()
  return url
}

function buildHeaders(accessToken, { hasBody, revision }, method) {
  const headers = withTraceId(config.get('tracing.header'), {
    Authorization: `Bearer ${accessToken}`,
    Accept: jsonApiMediaType
  })

  if (hasBody) {
    headers['Content-Type'] = jsonApiMediaType
  }

  if (revision !== undefined) {
    if (!Number.isSafeInteger(revision) || revision < 1) {
      throw refusal(
        errorKinds.problem,
        'CATALOGUE_API_INVALID_REVISION',
        method
      )
    }
    // A strong entity tag holding the revision, exactly as the API sends it
    headers['If-Match'] = `"${revision}"`
  }

  return headers
}

function unreachable(error, method) {
  const isTimeout =
    error?.name === 'TimeoutError' || error?.name === 'AbortError'
  return new CatalogueApiError({
    kind: errorKinds.unavailable,
    code: isTimeout ? 'CATALOGUE_API_TIMEOUT' : 'CATALOGUE_API_UNREACHABLE',
    method
  })
}

function parseJson(text) {
  if (text === '') {
    return { body: null }
  }

  try {
    return { body: JSON.parse(text) }
  } catch {
    return { body: null, isInvalid: true }
  }
}

function errorsIn(body) {
  const { isValid } = checkAgainst(errorDocument, body)
  return isValid ? readErrors(body) : []
}

function revisionOf(response) {
  const match = revisionTagPattern.exec(response.headers.get('etag') ?? '')
  return match ? Number(match[1]) : null
}

function tooLarge(method) {
  return invalidResponseError(method, ['body: too-large'])
}

/**
 * Reads the body as text, counting the bytes as they arrive, so an answer that
 * is too large is stopped without being held in memory. A declared length that
 * is too large is refused before anything is read.
 */
async function readBody(response, method) {
  const declaredBytes = Number(response.headers.get('content-length'))
  if (declaredBytes > maxResponseBytes) {
    await response.body?.cancel()
    throw tooLarge(method)
  }

  if (!response.body) {
    return ''
  }

  const decoder = new TextDecoder()
  let receivedBytes = 0
  let text = ''
  // Leaving the loop early, by the throw below, cancels the stream, so the rest
  // of an oversize answer is never read
  for await (const chunk of response.body) {
    receivedBytes += chunk.byteLength
    if (receivedBytes > maxResponseBytes) {
      throw tooLarge(method)
    }
    text += decoder.decode(chunk, { stream: true })
  }
  return text + decoder.decode()
}

/**
 * Sends the request and reads the whole body inside the timeout, so a body
 * that never finishes is stopped too.
 */
async function send(url, init, method) {
  try {
    const response = await fetch(url, {
      ...init,
      redirect: 'error',
      signal: AbortSignal.timeout(config.get('backendApi.timeout'))
    })
    return { response, text: await readBody(response, method) }
  } catch (error) {
    if (error instanceof CatalogueApiError) {
      throw error
    }
    throw unreachable(error, method)
  }
}

function readSuccess({ response, text }, schema, method) {
  const { body, isInvalid } = parseJson(text)
  if (isInvalid) {
    throw invalidResponseError(method, ['body: not-json'])
  }

  if (schema) {
    const { isValid, problems } = checkAgainst(schema, body)
    if (!isValid) {
      throw invalidResponseError(method, problems)
    }
  }

  return {
    status: response.status,
    body,
    revision: revisionOf(response),
    cacheControl: response.headers.get('cache-control')
  }
}

/**
 * Creates the client for one request. It reads the access token from the
 * request's own session at the time of each call, never from anywhere else.
 * @param {import('@hapi/hapi').Request} request
 */
export function createCatalogueApiClient(request) {
  /**
   * @param {string} method
   * @param {string} path - under /v1, for example /v1/me
   * @param {object} [options]
   * @param {object|URLSearchParams} [options.query]
   * @param {object} [options.body] - a JSON:API document
   * @param {number} [options.revision] - the data asset's revision, for If-Match
   * @param {import('joi').Schema} [options.schema] - checks a successful body
   * @returns {Promise<{ status: number, body: any, revision: number|null, cacheControl: string|null }>}
   */
  async function call(method, path, options = {}) {
    const { query, body, revision, schema } = options
    const accessToken = request.auth?.credentials?.accessToken
    if (typeof accessToken !== 'string' || accessToken === '') {
      throw refusal(
        errorKinds.noAccessToken,
        'CATALOGUE_API_NO_ACCESS_TOKEN',
        method
      )
    }

    const url = buildUrl(path, query, method)
    const hasBody = body !== undefined
    const headers = buildHeaders(accessToken, { hasBody, revision }, method)

    const result = await send(
      url,
      { method, headers, body: hasBody ? JSON.stringify(body) : undefined },
      method
    )

    if (result.response.ok) {
      return readSuccess(result, schema, method)
    }

    throw errorFromResponse(
      result.response.status,
      method,
      errorsIn(parseJson(result.text).body)
    )
  }

  return {
    get(path, options) {
      return call('GET', path, options)
    },
    post(path, options) {
      return call('POST', path, options)
    },
    patch(path, options) {
      return call('PATCH', path, options)
    },
    delete(path, options) {
      return call('DELETE', path, options)
    }
  }
}
