import { vi } from 'vitest'
import * as cheerio from 'cheerio'

import { createServer } from '#/server/server.js'
import { statusCodes } from '#/server/common/constants/status-codes.js'
import { formErrorsFrom } from '#/server/common/helpers/catalogue-api/form-errors.js'
import {
  backendRequests,
  fakeAccessToken,
  fetchMock,
  jsonApiMediaType,
  stubBackend
} from '#/test-helpers/catalogue-api.js'
import { exampleResponse, asFetchResponse } from '#/test-helpers/openapi.js'

const readPath = '/test-api/read'
const changePath = '/test-api/change'
const fieldsPath = '/test-api/fields'
const dataAssetPath = '/v1/data-assets/DA11111'
const problemTitle = 'Sorry, there is a problem with the service'
const notFoundTitle = 'Page not found'
const fakeTraceId = 'fake-trace-id-0001'

const signedIn = {
  strategy: 'session',
  credentials: {
    id: '11111111-1111-1111-1111-111111111111',
    displayName: 'Test User',
    accessToken: fakeAccessToken,
    signedInAt: '2026-12-08T08:00:00.000Z'
  }
}
const signedInWithNoToken = {
  strategy: 'session',
  credentials: { ...signedIn.credentials, accessToken: undefined }
}

function errorAnswer(status, code, extra = {}) {
  return [
    JSON.stringify({
      errors: [{ status: String(status), code, title: 'Fake', ...extra }]
    }),
    { status, headers: { 'content-type': jsonApiMediaType } }
  ]
}

function titleOf(response) {
  return cheerio.load(response.payload)('title').text().trim()
}

describe('The catalogue API plugin', () => {
  let server
  let logged

  beforeAll(async () => {
    server = await createServer()

    // Records what each request logs, so a test can say what was logged and
    // that no token was
    server.ext('onRequest', (request, h) => {
      for (const level of ['error', 'warn', 'info']) {
        const original = request.logger[level].bind(request.logger)
        request.logger[level] = (...args) => {
          logged.push({ level, args })
          return original(...args)
        }
      }
      return h.continue
    })

    server.route([
      {
        method: 'GET',
        path: readPath,
        async handler(request, h) {
          await request.catalogueApi.get(dataAssetPath)
          return h.response('read')
        }
      },
      {
        method: 'POST',
        path: changePath,
        options: { plugins: { crumb: false } },
        async handler(request, h) {
          await request.catalogueApi.patch(dataAssetPath, {
            body: { data: {} },
            revision: 3
          })
          return h.response('changed')
        }
      },
      {
        method: 'GET',
        path: fieldsPath,
        async handler(request, h) {
          try {
            await request.catalogueApi.get(dataAssetPath)
            return h.response('read')
          } catch (error) {
            const formErrors = formErrorsFrom(error, {
              '/data/relationships/domain': {
                id: 'domain',
                messages: { UNKNOWN_CODE: 'Select a domain' }
              }
            })
            if (!formErrors) {
              throw error
            }
            return h.response(formErrors).code(statusCodes.badRequest)
          }
        }
      }
    ])
    await server.initialize()
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  beforeEach(() => {
    logged = []
    stubBackend({
      [`GET ${dataAssetPath}`]: () => ['{"data":{}}', { status: 200 }]
    })
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  function get(url = readPath, auth = signedIn, headers = {}) {
    return server.inject({ method: 'GET', url, auth, headers })
  }

  function backendCalls(path) {
    return backendRequests().filter(({ url }) => new URL(url).pathname === path)
  }

  function loggedAt(level) {
    return logged.filter((entry) => entry.level === level)
  }

  describe('A page that calls the API', () => {
    test("Should send the user's own token, JSON:API and CDP's request ID", async () => {
      const response = await get(readPath, signedIn, {
        'x-cdp-request-id': fakeTraceId
      })

      expect(response.statusCode).toBe(statusCodes.ok)
      const [apiCall] = backendCalls(dataAssetPath)
      expect(apiCall.headers.get('authorization')).toBe(
        `Bearer ${fakeAccessToken}`
      )
      expect(apiCall.headers.get('accept')).toBe(jsonApiMediaType)
      expect(apiCall.headers.get('x-cdp-request-id')).toBe(fakeTraceId)
    })

    test('Should send the request ID with the call for the navigation too', async () => {
      await get(readPath, signedIn, { 'x-cdp-request-id': fakeTraceId })

      const [meCall] = backendCalls('/v1/me')
      expect(meCall.headers.get('x-cdp-request-id')).toBe(fakeTraceId)
    })

    test('Should send no request ID when the request has none', async () => {
      await get()

      expect(
        backendCalls(dataAssetPath)[0].headers.has('x-cdp-request-id')
      ).toBe(false)
    })

    test('Should send a change with If-Match and the JSON:API media type', async () => {
      stubBackend({
        [`PATCH ${dataAssetPath}`]: () => ['{"data":{}}', { status: 200 }]
      })

      const response = await server.inject({
        method: 'POST',
        url: changePath,
        auth: signedIn
      })

      expect(response.statusCode).toBe(statusCodes.ok)
      const [change] = backendCalls(dataAssetPath)
      expect(change.method).toBe('PATCH')
      expect(change.headers.get('if-match')).toBe('"3"')
      expect(change.headers.get('content-type')).toBe(jsonApiMediaType)
    })

    test('Should never call the API for a session with no access token, and show the problem page', async () => {
      const response = await get(readPath, signedInWithNoToken)

      expect(response.statusCode).toBe(statusCodes.internalServerError)
      expect(titleOf(response)).toContain(problemTitle)
      expect(fetchMock).not.toHaveBeenCalled()
      expect(loggedAt('error')[0].args[1]).toContain(
        'CATALOGUE_API_NO_ACCESS_TOKEN'
      )
    })

    test('Should never call the API for someone who is not signed in', async () => {
      const response = await server.inject({ method: 'GET', url: readPath })

      expect(response.statusCode).toBe(302)
      expect(response.headers.location).toBe(
        '/auth/sign-in?next=%2Ftest-api%2Fread'
      )
      expect(fetchMock).not.toHaveBeenCalled()
    })
  })

  describe('An error the page does not handle', () => {
    test.each([
      ['FORBIDDEN', 403],
      ['NOT_FOUND', 404],
      ['DATA_STEWARD_ONLY', 403],
      ['NO_CURRENT_DATA_OWNER', 409]
    ])(
      'Should show Page not found for %s, saying nothing of why',
      async (code, status) => {
        stubBackend({
          [`GET ${dataAssetPath}`]: () => errorAnswer(status, code)
        })

        const response = await get()

        expect(response.statusCode).toBe(statusCodes.notFound)
        expect(titleOf(response)).toContain(notFoundTitle)
        expect(response.payload).not.toContain(code)
      }
    )

    test('Should log a 403 as a security event at warn, with no token', async () => {
      stubBackend({
        [`GET ${dataAssetPath}`]: () =>
          asFetchResponse(exampleResponse('/v1/me', 'get', 403))
      })

      await get()

      const [event] = loggedAt('warn')
      expect(event.args[0].event).toMatchObject({
        action: 'catalogue-api-forbidden',
        category: ['iam'],
        outcome: 'failure'
      })
      expect(event.args[1]).toBe(
        `The catalogue API refused the user on GET ${readPath}`
      )
      expect(JSON.stringify(logged)).not.toContain(fakeAccessToken)
    })

    test('Should not log a 404 as a security event', async () => {
      stubBackend({
        [`GET ${dataAssetPath}`]: () => errorAnswer(404, 'NOT_FOUND')
      })

      await get()

      expect(loggedAt('warn')).toHaveLength(0)
    })

    test('Should show the problem page with status 429, and log it at warn', async () => {
      stubBackend({
        [`GET ${dataAssetPath}`]: () => errorAnswer(429, 'TOO_MANY_REQUESTS')
      })

      const response = await get()

      expect(response.statusCode).toBe(statusCodes.tooManyRequests)
      expect(titleOf(response)).toContain(problemTitle)
      expect(loggedAt('warn')[0].args[1]).toContain('TOO_MANY_REQUESTS')
    })

    test.each([
      ['a 500 with its code', () => errorAnswer(500, 'UNEXPECTED')],
      ['a 503 with its code', () => errorAnswer(503, 'DIRECTORY_UNAVAILABLE')],
      ['a 502 from a proxy', () => ['<html>fake</html>', { status: 502 }]]
    ])(
      'Should show the problem page with status 503 for %s',
      async (_scenario, answer) => {
        stubBackend({ [`GET ${dataAssetPath}`]: answer })

        const response = await get()

        expect(response.statusCode).toBe(statusCodes.serviceUnavailable)
        expect(titleOf(response)).toContain(problemTitle)
        expect(loggedAt('error').length).toBeGreaterThan(0)
      }
    )

    test('Should show the problem page when the API times out', async () => {
      stubBackend({
        [`GET ${dataAssetPath}`]: () => {
          throw new DOMException('fake', 'TimeoutError')
        }
      })

      const response = await get()

      expect(response.statusCode).toBe(statusCodes.serviceUnavailable)
      expect(titleOf(response)).toContain(problemTitle)
      expect(loggedAt('error')[0].args[1]).toContain('CATALOGUE_API_TIMEOUT')
    })

    test('Should show the problem page when the network fails', async () => {
      stubBackend({
        [`GET ${dataAssetPath}`]: () => {
          throw new TypeError('fetch failed')
        }
      })

      const response = await get()

      expect(response.statusCode).toBe(statusCodes.serviceUnavailable)
    })

    test('Should show the problem page with status 502 when a response fails its schema, and log where, never the values', async () => {
      stubBackend({
        'GET /v1/me': () => [
          JSON.stringify({
            data: { type: 'signedInUsers', id: 'fake-secret-value' }
          }),
          { status: 200 }
        ]
      })

      const response = await get()

      expect(response.statusCode).toBe(statusCodes.badGateway)
      expect(titleOf(response)).toContain(problemTitle)
      const [entry] = loggedAt('error')
      expect(entry.args[1]).toContain('CATALOGUE_API_INVALID_RESPONSE')
      expect(entry.args[1]).toContain('data.id: string.guid')
      expect(JSON.stringify(logged)).not.toContain('fake-secret-value')
    })

    test.each([
      ['a code the UI never causes', 'UNKNOWN_MEMBER', 400],
      ['a code it does not know', 'A_NEW_CODE', 400],
      ['a field error the page did not handle', 'REQUIRED', 400],
      ['a refusal the page did not handle', 'INVALID_STATE_CHANGE', 409],
      ['a changed revision the page did not handle', 'REVISION_MISMATCH', 412]
    ])(
      'Should show the problem page with status 500 for %s, logged at error with the code and the route',
      async (_scenario, code, status) => {
        stubBackend({
          [`GET ${dataAssetPath}`]: () => errorAnswer(status, code)
        })

        const response = await get()

        expect(response.statusCode).toBe(statusCodes.internalServerError)
        expect(titleOf(response)).toContain(problemTitle)
        expect(loggedAt('error')[0].args[1]).toBe(
          `The catalogue API call failed on GET ${readPath} with code ${code}`
        )
      }
    )

    test('Should show the problem page, with the route as written, for a failed change', async () => {
      stubBackend({
        [`PATCH ${dataAssetPath}`]: () =>
          errorAnswer(409, 'ID_MISMATCH', {
            source: { pointer: '/data/id' }
          })
      })

      const response = await server.inject({
        method: 'POST',
        url: changePath,
        auth: signedIn
      })

      expect(response.statusCode).toBe(statusCodes.internalServerError)
      expect(loggedAt('error')[0].args[1]).toContain(`on POST ${changePath}`)
    })

    test('Should keep the token and everything the API said out of every error page', async () => {
      const cases = [
        errorAnswer(403, 'FORBIDDEN', { detail: 'fake-api-detail' }),
        errorAnswer(404, 'NOT_FOUND', { detail: 'fake-api-detail' }),
        errorAnswer(429, 'TOO_MANY_REQUESTS', { detail: 'fake-api-detail' }),
        errorAnswer(500, 'UNEXPECTED', { detail: 'fake-api-detail' }),
        errorAnswer(400, 'UNKNOWN_MEMBER', { detail: 'fake-api-detail' }),
        ['<html>fake-api-detail</html>', { status: 502 }]
      ]

      for (const answer of cases) {
        stubBackend({ [`GET ${dataAssetPath}`]: () => answer })

        const response = await get()

        expect(response.payload).not.toContain(fakeAccessToken)
        expect(response.payload).not.toContain('Bearer')
        expect(response.payload).not.toContain('fake-api-detail')
        expect(JSON.stringify(response.headers)).not.toContain(fakeAccessToken)
      }
      expect(JSON.stringify(logged)).not.toContain(fakeAccessToken)
      expect(JSON.stringify(logged)).not.toContain('fake-api-detail')
    })
  })

  describe('An error the page handles', () => {
    test('Should let the page make a field error of a 404 with a field code, not Page not found (UD7)', async () => {
      stubBackend({
        [`GET ${dataAssetPath}`]: () =>
          errorAnswer(404, 'UNKNOWN_CODE', {
            source: { pointer: '/data/relationships/domain' }
          })
      })

      const response = await get(fieldsPath)

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(response.result).toEqual({
        errorSummary: [{ text: 'Select a domain', href: '#domain' }],
        fieldErrors: { domain: { text: 'Select a domain' } }
      })
    })

    test('Should show the problem page when the page cannot show the error against any field', async () => {
      stubBackend({
        [`GET ${dataAssetPath}`]: () =>
          errorAnswer(400, 'REQUIRED', {
            source: { pointer: '/data/attributes/other' }
          })
      })

      const response = await get(fieldsPath)

      expect(response.statusCode).toBe(statusCodes.internalServerError)
      expect(titleOf(response)).toContain(problemTitle)
    })
  })
})
