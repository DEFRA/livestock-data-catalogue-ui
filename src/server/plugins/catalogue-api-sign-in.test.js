import { vi } from 'vitest'
import * as cheerio from 'cheerio'

import { createServer } from '#/server/server.js'
import { statusCodes } from '#/server/common/constants/status-codes.js'
import {
  clearedCookieNames,
  cookieHeader,
  sessionCookieName,
  signIn,
  stubEntraId
} from '#/test-helpers/auth-flow.js'
import {
  fakeAccessToken,
  jsonApiMediaType,
  meResponse
} from '#/test-helpers/catalogue-api.js'

const readPath = '/test-api/read'
const changePath = '/test-api/change'
const dataAssetPath = '/v1/data-assets/DA11111'
const problemTitle = 'Sorry, there is a problem with the service'
const minuteMs = 60 * 1000
const formContentType = 'application/x-www-form-urlencoded'
const maxReturnPathLength = 2000

describe('A 401 from the catalogue API', () => {
  let server
  let oidc
  let logged

  beforeAll(async () => {
    server = await createServer()
    server.ext('onRequest', (request, h) => {
      for (const level of ['error', 'warn']) {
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
            revision: 1
          })
          return h.response('changed')
        }
      }
    ])
    await server.initialize()
    oidc = server.plugins['hapi-auth-oidc'].oidc
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  beforeEach(() => {
    logged = []
    stubEntraId(oidc)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  /** The backend refuses the token on every call except GET /v1/me */
  function refuseTheToken() {
    globalThis.fetch.mockImplementation((input) =>
      Promise.resolve(
        new URL(String(input)).pathname === '/v1/me'
          ? new Response(...meResponse(['DataSteward']))
          : new Response(
              JSON.stringify({
                errors: [{ status: '401', title: 'Unauthorized' }]
              }),
              { status: 401, headers: { 'content-type': jsonApiMediaType } }
            )
      )
    )
  }

  /** Signs in, then makes the session look like it was started a while ago */
  async function signInMinutesAgo(minutes) {
    const saveSession = vi.spyOn(server.userSessionCache, 'set')
    const { jar } = await signIn(server)
    const [sessionId, session] = saveSession.mock.calls[0]
    await server.userSessionCache.set(sessionId, {
      ...session,
      signedInAt: new Date(Date.now() - minutes * minuteMs).toISOString()
    })
    saveSession.mockRestore()
    return { jar, sessionId }
  }

  function get(jar, url = readPath) {
    return server.inject({
      method: 'GET',
      url,
      headers: { cookie: cookieHeader(jar) }
    })
  }

  function post(jar) {
    return server.inject({
      method: 'POST',
      url: changePath,
      headers: {
        cookie: cookieHeader(jar),
        'content-type': formContentType
      },
      payload: ''
    })
  }

  describe('The first time, more than 5 minutes after signing in', () => {
    test('Should drop the session and send the user to sign in again, with the page they asked for', async () => {
      const { jar, sessionId } = await signInMinutesAgo(30)
      refuseTheToken()

      const response = await get(jar, `${readPath}?q=a%20b`)

      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(response.headers.location).toBe(
        `/auth/sign-in?next=${encodeURIComponent(`${readPath}?q=a%20b`)}`
      )
      expect(clearedCookieNames(response)).toContain(sessionCookieName)
      expect(await server.userSessionCache.get(sessionId)).toBeNull()
      expect(response.headers['cache-control']).toBe('no-store')
    })

    test('Should log it at warn, with the route and never the token', async () => {
      const { jar } = await signInMinutesAgo(30)
      refuseTheToken()

      await get(jar)

      const warnings = logged.filter(({ level }) => level === 'warn')
      expect(warnings.map(({ args }) => args[0])).toContain(
        `The catalogue API refused the access token on GET ${readPath}, so the session was dropped and the user was sent to sign in again`
      )
      expect(JSON.stringify(logged)).not.toContain(fakeAccessToken)
    })

    test('Should send the page address, without the query, after a POST', async () => {
      const { jar, sessionId } = await signInMinutesAgo(30)
      refuseTheToken()

      const response = await post(jar)

      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(response.headers.location).toBe(
        `/auth/sign-in?next=${encodeURIComponent(changePath)}`
      )
      expect(await server.userSessionCache.get(sessionId)).toBeNull()
    })

    test('Should send only the path when the query would make the return path too long for the sign-in page', async () => {
      const { jar } = await signInMinutesAgo(30)
      refuseTheToken()
      const longQuery = `?q=${'a'.repeat(maxReturnPathLength)}`

      const response = await get(jar, `${readPath}${longQuery}`)

      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(response.headers.location).toBe(
        `/auth/sign-in?next=${encodeURIComponent(readPath)}`
      )
    })

    test('Should accept the address it sends the user to, so the sign-in page does not refuse it', async () => {
      const { jar } = await signInMinutesAgo(30)
      refuseTheToken()
      const refused = await get(jar, `${readPath}?q=a%20b`)

      const response = await server.inject({
        method: 'GET',
        url: refused.headers.location
      })

      expect(response.statusCode).toBe(302)
      expect(response.headers.location).toBe(
        'https://login.microsoftonline.com/fake/authorize'
      )
    })
  })

  describe('Within 5 minutes of signing in, or a second time', () => {
    test.each([
      ['just signed in', 0],
      ['signed in 4 minutes ago', 4]
    ])(
      'Should show the problem page with status 503 for someone who %s, and not send them round again',
      async (_scenario, minutes) => {
        const { jar, sessionId } = await signInMinutesAgo(minutes)
        refuseTheToken()

        const response = await get(jar)

        expect(response.statusCode).toBe(statusCodes.serviceUnavailable)
        expect(response.headers.location).toBeUndefined()
        expect(cheerio.load(response.payload)('head > title').text()).toContain(
          problemTitle
        )
        expect(clearedCookieNames(response)).not.toContain(sessionCookieName)
        expect(await server.userSessionCache.get(sessionId)).not.toBeNull()
      }
    )

    test('Should log it at error, with the route and never the token', async () => {
      const { jar } = await signInMinutesAgo(0)
      refuseTheToken()

      await get(jar)

      const [entry] = logged.filter(({ level }) => level === 'error')
      expect(entry.args[1]).toBe(
        `The catalogue API refused the access token on GET ${readPath}, within 5 minutes of sign-in, so the user was not sent to sign in again`
      )
      expect(JSON.stringify(logged)).not.toContain(fakeAccessToken)
    })

    test('Should break the loop: a second 401 straight after signing in again shows the problem page', async () => {
      const first = await signInMinutesAgo(30)
      refuseTheToken()
      const refused = await get(first.jar)
      expect(refused.statusCode).toBe(statusCodes.seeOther)

      const { jar } = await signIn(server)
      const second = await get(jar)

      expect(second.statusCode).toBe(statusCodes.serviceUnavailable)
      expect(second.headers.location).toBeUndefined()
    })

    test('Should send a user round again only after the 5 minutes have passed', async () => {
      const { jar } = await signInMinutesAgo(5)
      refuseTheToken()

      const response = await get(jar)

      expect(response.statusCode).toBe(statusCodes.seeOther)
    })
  })
})
