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

const jsonApiMediaType = 'application/vnd.api+json'
const apiPathPattern = /^\/v1(?:\/[A-Za-z0-9_-]+)+$/
const revisionTagPattern = /^"(\d{1,15})"$/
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
  for await (const chunk of response.body) {
    receivedBytes += chunk.byteLength
    if (receivedBytes > maxResponseBytes) {
      throw tooLarge(method)
    }
    text += decoder.decode(chunk, { stream: true })
  }
  return text + decoder.decode()
}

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

export function createCatalogueApiClient(request) {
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
