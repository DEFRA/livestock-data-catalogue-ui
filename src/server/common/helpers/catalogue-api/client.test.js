import { vi } from 'vitest'
import Joi from 'joi'

import { config } from '#/config/config.js'
import { asFetchResponse, exampleResponse } from '#/test-helpers/openapi.js'
import {
  backendAddress,
  backendRequests,
  fakeAccessToken,
  fetchMock,
  jsonApiMediaType,
  meResponse,
  stubBackend
} from '#/test-helpers/catalogue-api.js'
import { createCatalogueApiClient } from './client.js'
import { CatalogueApiError, errorKinds } from './errors.js'
import { signedInUserDocument } from './response-schemas.js'

function requestWith(credentials) {
  return { auth: { credentials } }
}

const dataAssetPath = '/v1/data-assets/DA11111'
const signedIn = requestWith({ accessToken: fakeAccessToken })

function clientFor(request = signedIn) {
  return createCatalogueApiClient(request)
}

async function failureOf(call) {
  try {
    await call()
  } catch (error) {
    return error
  }
  throw new Error('The call did not fail')
}

function answer(body, init = {}) {
  return [JSON.stringify(body), init]
}

describe('#createCatalogueApiClient', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  describe('A call', () => {
    test("Should send the user's own token, ask for JSON:API and read the answer", async () => {
      stubBackend({ 'GET /v1/me': () => meResponse(['DataSteward']) })

      const result = await clientFor().get('/v1/me', {
        schema: signedInUserDocument
      })

      const [request] = backendRequests()
      expect(request.method).toBe('GET')
      expect(request.url).toBe(`${backendAddress}/v1/me`)
      expect(request.headers.get('authorization')).toBe(
        `Bearer ${fakeAccessToken}`
      )
      expect(request.headers.get('accept')).toBe(jsonApiMediaType)
      expect(request.headers.has('content-type')).toBe(false)
      expect(request.headers.has('if-match')).toBe(false)
      expect(result.status).toBe(200)
      expect(result.body.data.type).toBe('signedInUsers')
    })

    test('Should send the query as the API expects it, leaving out anything undefined', async () => {
      stubBackend({ 'GET /v1/organisations': () => answer({ data: [] }) })

      await clientFor().get('/v1/organisations', {
        query: { 'page[size]': 100, include: undefined, other: null, q: 'a b' }
      })

      expect(backendRequests()[0].url).toBe(
        `${backendAddress}/v1/organisations?page%5Bsize%5D=100&q=a+b`
      )
    })

    test('Should send a query built from URLSearchParams', async () => {
      stubBackend({ 'GET /v1/organisations': () => answer({ data: [] }) })

      await clientFor().get('/v1/organisations', {
        query: new URLSearchParams({ 'page[number]': '2' })
      })

      expect(backendRequests()[0].url).toBe(
        `${backendAddress}/v1/organisations?page%5Bnumber%5D=2`
      )
    })

    test('Should send a change with a JSON:API body and the data asset revision as a strong entity tag in If-Match', async () => {
      const body = { data: { type: 'dataAssets', id: 'DA11111' } }
      stubBackend({
        'PATCH /v1/data-assets/DA11111': () => answer({ data: {} })
      })

      await clientFor().patch('/v1/data-assets/DA11111', {
        body,
        revision: 7
      })

      const [request] = backendRequests()
      expect(request.method).toBe('PATCH')
      expect(request.headers.get('content-type')).toBe(jsonApiMediaType)
      expect(request.headers.get('if-match')).toBe('"7"')
      expect(await request.json()).toEqual(body)
    })

    test.each([
      ['post', 'POST'],
      ['delete', 'DELETE']
    ])('Should send a %s call with its own method', async (name, method) => {
      stubBackend({
        [`${method} /v1/keywords`]: () => answer({ data: {} })
      })

      await clientFor()[name]('/v1/keywords')

      expect(backendRequests()[0].method).toBe(method)
    })

    test.each([0, -1, 1.5, '7', Number.NaN, null])(
      'Should refuse the revision %j, which is not a revision number, without calling the API',
      async (revision) => {
        stubBackend()

        const error = await failureOf(() =>
          clientFor().patch('/v1/data-assets/DA11111', { body: {}, revision })
        )

        expect(error).toBeInstanceOf(CatalogueApiError)
        expect(error.code).toBe('CATALOGUE_API_INVALID_REVISION')
        expect(error.kind).toBe(errorKinds.problem)
        expect(fetchMock).not.toHaveBeenCalled()
      }
    )

    test('Should never follow a redirect with the token', async () => {
      stubBackend({ 'GET /v1/me': () => meResponse() })

      await clientFor().get('/v1/me')

      expect(fetchMock.mock.calls[0][1].redirect).toBe('error')
    })

    test('Should give up after the timeout on every call', async () => {
      stubBackend({ 'GET /v1/me': () => meResponse() })

      await clientFor().get('/v1/me')

      expect(fetchMock.mock.calls[0][1].signal).toBeInstanceOf(AbortSignal)
    })

    test('Should read a revision from the ETag, and the cache rules the API sent', async () => {
      stubBackend({
        'GET /v1/data-assets/DA11111': () =>
          answer(
            { data: {} },
            { headers: { etag: '"12"', 'cache-control': 'no-store' } }
          )
      })

      const result = await clientFor().get('/v1/data-assets/DA11111')

      expect(result.revision).toBe(12)
      expect(result.cacheControl).toBe('no-store')
    })

    test.each(['W/"12"', '12', '"abc"', '"-1"', '"1234567890123456"'])(
      'Should not read a revision from the ETag %s, which the API never sends',
      async (etag) => {
        stubBackend({
          'GET /v1/data-assets/DA11111': () =>
            answer({ data: {} }, { headers: { etag } })
        })

        const result = await clientFor().get('/v1/data-assets/DA11111')

        expect(result.revision).toBeNull()
      }
    )

    test('Should give no revision when there is no ETag', async () => {
      stubBackend({ 'GET /v1/me': () => meResponse() })

      expect((await clientFor().get('/v1/me')).revision).toBeNull()
    })

    test('Should read a success that has no body', async () => {
      stubBackend({
        'DELETE /v1/data-assets/DA11111': () => [null, { status: 204 }]
      })

      const result = await clientFor().delete('/v1/data-assets/DA11111', {
        revision: 3
      })

      expect(result).toMatchObject({ status: 204, body: null })
    })
  })

  describe('A session with no access token', () => {
    test.each([
      ['no credentials', requestWith(undefined)],
      ['no auth at all', {}],
      ['credentials with no token', requestWith({ id: 'fake-user-id' })],
      ['an empty token', requestWith({ accessToken: '' })],
      ['a token that is not text', requestWith({ accessToken: 42 })]
    ])('Should never call fetch with %s', async (_scenario, request) => {
      stubBackend()

      const error = await failureOf(() => clientFor(request).get('/v1/me'))

      expect(error).toMatchObject({
        kind: errorKinds.noAccessToken,
        code: 'CATALOGUE_API_NO_ACCESS_TOKEN'
      })
      expect(fetchMock).not.toHaveBeenCalled()
    })
  })

  describe('The address', () => {
    test.each([
      ['a full address', 'https://evil.example/v1/me'],
      ['a path outside /v1', '/health'],
      ['a path that climbs out of /v1', '/v1/../health'],
      ['a path with an encoded dot', '/v1/%2e%2e/health'],
      ['a path with a query', '/v1/me?x=1'],
      ['a path with a fragment', '/v1/me#x'],
      ['a path that starts with two slashes', '//evil.example/v1/me'],
      ['a path with an empty segment', '/v1//me'],
      ['a path with a trailing slash', '/v1/me/'],
      ['nothing after /v1', '/v1'],
      ['a path with a space', '/v1/data assets'],
      ['a path with a backslash', '/v1\\me'],
      ['a path that is not text', undefined]
    ])('Should refuse %s, without calling the API', async (_scenario, path) => {
      stubBackend()

      const error = await failureOf(() => clientFor().get(path))

      expect(error).toMatchObject({
        kind: errorKinds.problem,
        code: 'CATALOGUE_API_INVALID_PATH'
      })
      expect(fetchMock).not.toHaveBeenCalled()
    })

    test.each([
      '/v1/me',
      '/v1/data-assets/DA11111',
      '/v1/domains/OFFICIAL_SENSITIVE'
    ])('Should accept %s', async (path) => {
      stubBackend({ [`GET ${path}`]: () => answer({ data: {} }) })

      await clientFor().get(path)

      expect(backendRequests()[0].url).toBe(`${backendAddress}${path}`)
    })

    test('Should refuse to call when there is no backend address', async () => {
      stubBackend()
      const realGet = config.get.bind(config)
      vi.spyOn(config, 'get').mockImplementation((key) =>
        key === 'backendApi.url' ? null : realGet(key)
      )

      const error = await failureOf(() => clientFor().get('/v1/me'))

      expect(error.code).toBe('CATALOGUE_API_NOT_CONFIGURED')
      expect(fetchMock).not.toHaveBeenCalled()
    })
  })

  describe('When the API cannot be used', () => {
    test('Should stop waiting at the timeout', async () => {
      const realGet = config.get.bind(config)
      vi.spyOn(config, 'get').mockImplementation((key) =>
        key === 'backendApi.timeout' ? 10 : realGet(key)
      )
      stubBackend({
        'GET /v1/me': async () => {
          await new Promise((resolve) => setTimeout(resolve, 60))
          return meResponse()
        }
      })

      const error = await failureOf(() => clientFor().get('/v1/me'))

      expect(error).toMatchObject({
        kind: errorKinds.unavailable,
        code: 'CATALOGUE_API_TIMEOUT'
      })
    })

    test.each(['TimeoutError', 'AbortError'])(
      'Should call a %s a timeout',
      async (name) => {
        stubBackend()
        fetchMock.mockReject(new DOMException('fake', name))

        const error = await failureOf(() => clientFor().get('/v1/me'))

        expect(error.code).toBe('CATALOGUE_API_TIMEOUT')
      }
    )

    test('Should treat a network failure as the API being unavailable, without its message', async () => {
      stubBackend()
      fetchMock.mockReject(
        Object.assign(new TypeError('fetch failed: fake-secret-detail'), {
          cause: { code: 'ECONNREFUSED' }
        })
      )

      const error = await failureOf(() => clientFor().get('/v1/me'))

      expect(error).toMatchObject({
        kind: errorKinds.unavailable,
        code: 'CATALOGUE_API_UNREACHABLE'
      })
      expect(error.message).not.toContain('fake-secret-detail')
    })

    test('Should say a change may have been saved when it timed out', async () => {
      stubBackend()
      fetchMock.mockReject(new DOMException('fake', 'TimeoutError'))

      const error = await failureOf(() =>
        clientFor().patch('/v1/data-assets/DA11111', { body: {}, revision: 1 })
      )

      expect(error.mayHaveSaved).toBe(true)
    })

    test('Should refuse a success that is not JSON', async () => {
      stubBackend({
        'GET /v1/me': () => ['<html>fake</html>', { status: 200 }]
      })

      const error = await failureOf(() => clientFor().get('/v1/me'))

      expect(error).toMatchObject({
        kind: errorKinds.invalidResponse,
        problems: ['body: not-json']
      })
    })

    test('Should refuse a success that fails its schema, naming the members and not their values', async () => {
      const body = exampleResponse('/v1/me', 'get', 200).body
      body.data.id = 'fake-secret-value'
      stubBackend({ 'GET /v1/me': () => answer(body) })

      const error = await failureOf(() =>
        clientFor().get('/v1/me', { schema: signedInUserDocument })
      )

      expect(error).toMatchObject({
        kind: errorKinds.invalidResponse,
        problems: ['data.id: string.guid']
      })
      expect(JSON.stringify(error)).not.toContain('fake-secret-value')
    })

    test('Should not check a success with no schema', async () => {
      stubBackend({ 'GET /v1/me': () => answer({ anything: true }) })

      const result = await clientFor().get('/v1/me', { schema: Joi.any() })

      expect(result.body).toEqual({ anything: true })
    })
  })

  describe('An answer that is too large', () => {
    const fiveMegabytes = 5 * 1024 * 1024

    function jsonOfBytes(bytes) {
      const wrapper = '{"data":""}'
      return `{"data":"${'a'.repeat(bytes - wrapper.length)}"}`
    }

    test('Should read an answer of exactly 5 MB', async () => {
      const text = jsonOfBytes(fiveMegabytes)
      stubBackend({ 'GET /v1/me': () => [text, { status: 200 }] })

      const result = await clientFor().get('/v1/me')

      expect(result.body.data).toHaveLength(
        fiveMegabytes - '{"data":""}'.length
      )
    })

    test.each([
      ['a success', 200],
      ['an error', 500]
    ])(
      'Should refuse %s of more than 5 MB as an invalid response, without a schema',
      async (_scenario, status) => {
        const text = jsonOfBytes(fiveMegabytes + 1)
        stubBackend({ 'GET /v1/me': () => [text, { status }] })

        const error = await failureOf(() => clientFor().get('/v1/me'))

        expect(error).toMatchObject({
          kind: errorKinds.invalidResponse,
          problems: ['body: too-large']
        })
      }
    )

    test('Should refuse an answer that says it is too large before reading it', async () => {
      const cancel = vi.fn()
      stubBackend({
        'GET /v1/me': () => [
          new ReadableStream({
            pull(controller) {
              controller.enqueue(new TextEncoder().encode('{}'))
            },
            cancel
          }),
          {
            status: 200,
            headers: { 'content-length': String(fiveMegabytes + 1) }
          }
        ]
      })

      const error = await failureOf(() => clientFor().get('/v1/me'))

      expect(error.problems).toEqual(['body: too-large'])
      expect(cancel).toHaveBeenCalled()
    })

    test('Should count the bytes as they arrive and stop reading at the limit, when the answer says nothing about its length', async () => {
      const chunk = new TextEncoder().encode('a'.repeat(1024 * 1024))
      let pulls = 0
      const cancel = vi.fn()
      stubBackend({
        'GET /v1/me': () => [
          new ReadableStream({
            pull(controller) {
              pulls += 1
              controller.enqueue(chunk)
            },
            cancel
          }),
          { status: 200 }
        ]
      })

      const error = await failureOf(() => clientFor().get('/v1/me'))

      expect(error.problems).toEqual(['body: too-large'])
      expect(cancel).toHaveBeenCalled()
      expect(pulls).toBeLessThan(10)
    })

    test('Should count bytes, not characters, so multi-byte text cannot get past the limit', async () => {
      // Each character is 3 bytes, so 1.8 million of them is over 5 MB
      const text = `"${'€'.repeat(1_800_000)}"`
      stubBackend({ 'GET /v1/me': () => [text, { status: 200 }] })

      const error = await failureOf(() => clientFor().get('/v1/me'))

      expect(error.problems).toEqual(['body: too-large'])
    })

    test('Should read text that is split across chunks in the middle of a character', async () => {
      const bytes = new TextEncoder().encode('{"data":"€"}')
      const split = bytes.indexOf(0xe2) + 1
      stubBackend({
        'GET /v1/me': () => [
          new ReadableStream({
            start(controller) {
              controller.enqueue(bytes.slice(0, split))
              controller.enqueue(bytes.slice(split))
              controller.close()
            }
          }),
          { status: 200 }
        ]
      })

      const result = await clientFor().get('/v1/me')

      expect(result.body).toEqual({ data: '€' })
    })

    test('Should say a change may have been saved when its answer was too large', async () => {
      stubBackend({
        [`PATCH ${dataAssetPath}`]: () => [
          jsonOfBytes(fiveMegabytes + 1),
          { status: 200 }
        ]
      })

      const error = await failureOf(() =>
        clientFor().patch(dataAssetPath, { body: {}, revision: 1 })
      )

      expect(error.mayHaveSaved).toBe(true)
    })
  })

  describe('An error answer', () => {
    test.each([
      [401, 'CATALOGUE_API_STATUS_401', errorKinds.signIn],
      [403, 'FORBIDDEN', errorKinds.notFound]
    ])("Should read the contract's %s example", async (status, code, kind) => {
      stubBackend({
        'GET /v1/me': () =>
          asFetchResponse(exampleResponse('/v1/me', 'get', status))
      })

      const error = await failureOf(() => clientFor().get('/v1/me'))

      expect(error).toMatchObject({ status, code, kind, method: 'GET' })
    })

    test.each([
      [429, 'TOO_MANY_REQUESTS', errorKinds.tooManyRequests],
      [500, 'UNEXPECTED', errorKinds.unavailable]
    ])('Should read a %s with its code', async (status, code, kind) => {
      stubBackend({
        'GET /v1/me': () =>
          answer(
            { errors: [{ status: String(status), code, title: 'Fake' }] },
            { status }
          )
      })

      const error = await failureOf(() => clientFor().get('/v1/me'))

      expect(error).toMatchObject({ status, code, kind, method: 'GET' })
    })

    test('Should keep what a page needs: the code, the member at fault and the meta', async () => {
      stubBackend({
        'PATCH /v1/data-assets/DA11111': () =>
          answer(
            {
              errors: [
                {
                  status: '400',
                  code: 'REQUIRED',
                  title: 'Required',
                  detail: 'fake-detail',
                  source: { pointer: '/data/attributes/titleName' }
                }
              ]
            },
            { status: 400 }
          )
      })

      const error = await failureOf(() =>
        clientFor().patch('/v1/data-assets/DA11111', { body: {}, revision: 1 })
      )

      expect(error.kind).toBe(errorKinds.field)
      expect(error.errors).toEqual([
        {
          code: 'REQUIRED',
          status: '400',
          pointer: '/data/attributes/titleName'
        }
      ])
    })

    test('Should make a 404 with a field code a field error, not a page that does not exist (UD7)', async () => {
      stubBackend({
        'PATCH /v1/data-assets/DA11111': () =>
          answer(
            {
              errors: [
                {
                  status: '404',
                  code: 'UNKNOWN_CODE',
                  title: 'Unknown code',
                  source: { pointer: '/data/relationships/domain' }
                }
              ]
            },
            { status: 404 }
          )
      })

      const error = await failureOf(() =>
        clientFor().patch('/v1/data-assets/DA11111', { body: {}, revision: 1 })
      )

      expect(error.kind).toBe(errorKinds.field)
    })

    test('Should read a 412 as a changed revision', async () => {
      stubBackend({
        'PATCH /v1/data-assets/DA11111': () =>
          answer(
            {
              errors: [
                { status: '412', code: 'REVISION_MISMATCH', title: 'Changed' }
              ]
            },
            { status: 412 }
          )
      })

      const error = await failureOf(() =>
        clientFor().patch('/v1/data-assets/DA11111', { body: {}, revision: 1 })
      )

      expect(error).toMatchObject({
        kind: errorKinds.revision,
        status: 412
      })
    })

    test.each([
      ['an HTML page from a proxy', '<html>Bad gateway</html>', 502],
      ['an empty body', '', 503],
      ['JSON with no errors', '{"message":"fake"}', 500],
      [
        'an error with a code that has the wrong shape',
        '{"errors":[{"status":"500","code":"bad code"}]}',
        500
      ]
    ])(
      'Should treat %s as the API being unavailable',
      async (_scenario, text, status) => {
        stubBackend({ 'GET /v1/me': () => [text, { status }] })

        const error = await failureOf(() => clientFor().get('/v1/me'))

        expect(error).toMatchObject({
          kind: errorKinds.unavailable,
          code: `CATALOGUE_API_STATUS_${status}`,
          errors: []
        })
      }
    )

    test('Should keep the token out of the error', async () => {
      stubBackend({
        'GET /v1/me': () =>
          asFetchResponse(exampleResponse('/v1/me', 'get', 403))
      })

      const error = await failureOf(() => clientFor().get('/v1/me'))

      expect(
        `${error.message} ${error.stack} ${JSON.stringify(error)}`
      ).not.toContain(fakeAccessToken)
    })
  })
})
