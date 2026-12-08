import { vi } from 'vitest'
import * as cheerio from 'cheerio'

import { createServer } from '#/server/server.js'
import { statusCodes } from '#/server/common/constants/status-codes.js'
import {
  cookieHeader,
  loadCrumb,
  signIn,
  stubEntraId
} from '#/test-helpers/auth-flow.js'
import {
  backendAddress,
  jsonApiMediaType,
  meResponse
} from '#/test-helpers/catalogue-api.js'
import { asFetchResponse, exampleResponse } from '#/test-helpers/openapi.js'

const capabilitiesPath = '/test-api/capabilities'
const problemTitle = 'Sorry, there is a problem with the service'
const minuteMs = 60 * 1000
const formContentType = 'application/x-www-form-urlencoded'
const personId = '00000000-0000-4000-8000-000000000201'

describe('Reading what the signed-in user may see from the API (UD4)', () => {
  let server
  let oidc
  let logged
  let backendAnswer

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
    server.route({
      method: 'GET',
      path: capabilitiesPath,
      handler: (request) => request.app.userCapabilities ?? { none: true }
    })
    await server.initialize()
    oidc = server.plugins['hapi-auth-oidc'].oidc
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  beforeEach(() => {
    logged = []
    stubEntraId(oidc)
    backendAnswer = () => new Response(...meResponse(['DataSteward'], personId))
    const entraAnswer = globalThis.fetch.getMockImplementation()
    globalThis.fetch.mockImplementation((input) =>
      String(input).startsWith(backendAddress)
        ? Promise.resolve(backendAnswer())
        : entraAnswer(input)
    )
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  function answerWith(status, code) {
    return new Response(
      JSON.stringify({
        errors: [
          { status: String(status), ...(code ? { code } : {}), title: 'Fake' }
        ]
      }),
      { status, headers: { 'content-type': jsonApiMediaType } }
    )
  }

  function meCalls() {
    return globalThis.fetch.mock.calls.filter(
      ([input]) => new URL(String(input)).pathname === '/v1/me'
    )
  }

  function get(jar, url = capabilitiesPath) {
    return server.inject({
      method: 'GET',
      url,
      headers: { cookie: cookieHeader(jar) }
    })
  }

  test('Should read the roles and registered person once for a signed-in user, before the page', async () => {
    const { jar } = await signIn(server)

    const response = await get(jar)

    expect(response.result).toMatchObject({
      roles: ['DataSteward'],
      personId,
      canManageDataAssets: true,
      canCreateDataAssets: true,
      canAdministerCatalogue: false
    })
    expect(meCalls()).toHaveLength(1)
  })

  test('Should send the roles of someone with both roles as both sets of capabilities', async () => {
    backendAnswer = () =>
      new Response(...meResponse(['Administrator', 'DataSteward']))
    const { jar } = await signIn(server)

    const response = await get(jar)

    expect(response.result).toMatchObject({
      canManageDataAssets: true,
      canCreateDataAssets: true,
      canAdministerCatalogue: true
    })
  })

  test('Should give a catalogue user no extra capabilities', async () => {
    backendAnswer = () => new Response(...meResponse(['CatalogueUser']))
    const { jar } = await signIn(server)

    const response = await get(jar)

    expect(response.result).toMatchObject({
      canManageDataAssets: false,
      canCreateDataAssets: false,
      canAdministerCatalogue: false
    })
  })

  test('Should keep the answer in the session for 5 minutes, so the next pages make no call', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-08T12:00:00Z'))
    const { jar } = await signIn(server)

    await get(jar)
    vi.setSystemTime(new Date('2026-12-08T12:04:59Z'))
    const second = await get(jar)

    expect(second.result.roles).toEqual(['DataSteward'])
    expect(meCalls()).toHaveLength(1)
  })

  test('Should read the answer again after 5 minutes, so a role taken away shows', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-08T12:00:00Z'))
    const { jar } = await signIn(server)
    await get(jar)
    backendAnswer = () => new Response(...meResponse(['CatalogueUser']))

    vi.setSystemTime(new Date('2026-12-08T12:05:00Z'))
    const response = await get(jar)

    expect(meCalls()).toHaveLength(2)
    expect(response.result.canCreateDataAssets).toBe(false)
  })

  test('Should keep the roles out of the session that holds the tokens', async () => {
    const saveSession = vi.spyOn(server.userSessionCache, 'set')
    const { jar } = await signIn(server)
    await get(jar)

    expect(
      saveSession.mock.calls.every(
        ([, session]) => !('roles' in session) && !('capabilities' in session)
      )
    ).toBe(true)
  })

  describe('For someone who is not signed in, and for routes that do not need it', () => {
    test('Should make no call for a page that does not need sign-in', async () => {
      const response = await server.inject({ method: 'GET', url: '/cookies' })

      expect(response.statusCode).toBe(statusCodes.ok)
      expect(meCalls()).toHaveLength(0)
    })

    test('Should make no call for the sign out page, so signing out never needs the backend', async () => {
      const { jar } = await signIn(server)
      backendAnswer = () => {
        throw new TypeError('the backend is down')
      }

      const response = await get(jar, '/auth/sign-out')

      expect(response.statusCode).toBe(statusCodes.ok)
      expect(meCalls()).toHaveLength(0)
    })

    test('Should let a user sign out when the backend is down', async () => {
      const { jar } = await signIn(server)
      const { crumb } = await loadCrumb(server, '/auth/sign-out', jar)
      backendAnswer = () => {
        throw new TypeError('the backend is down')
      }

      const response = await server.inject({
        method: 'POST',
        url: '/auth/sign-out',
        headers: {
          cookie: cookieHeader(jar),
          'content-type': formContentType
        },
        payload: new URLSearchParams({ crumb }).toString()
      })

      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(meCalls()).toHaveLength(0)
    })
  })

  describe('On a page that is open to everyone (the footer pages)', () => {
    function navigationOf(response) {
      return cheerio
        .load(response.payload)('.govuk-service-navigation a')
        .map((_index, link) =>
          cheerio.load(response.payload)(link).text().trim()
        )
        .get()
    }

    test.each([
      [
        'times out',
        () => {
          throw new DOMException('fake', 'TimeoutError')
        }
      ],
      ['fails on the network', () => Promise.reject(new TypeError('down'))],
      ['answers 500', () => answerWith(500, 'UNEXPECTED')],
      ['answers 429', () => answerWith(429, 'TOO_MANY_REQUESTS')],
      ['refuses the token with 401', () => answerWith(401)],
      [
        'says the user has no catalogue role',
        () =>
          new Response(
            ...asFetchResponse(exampleResponse('/v1/me', 'get', 403))
          )
      ],
      [
        'answers something that fails its schema',
        () => new Response('{"data":{}}', { status: 200 })
      ]
    ])(
      'Should still open the cookies page, with only the links everyone may see, when GET /v1/me %s',
      async (_scenario, answer) => {
        const { jar } = await signIn(server)
        backendAnswer = answer

        const response = await get(jar, '/cookies')

        expect(response.statusCode).toBe(statusCodes.ok)
        expect(response.headers.location).toBeUndefined()
        expect(navigationOf(response)).toEqual(['Data assets', 'Sign out'])
        expect(cheerio.load(response.payload)('h1').text()).toContain('Cookies')
      }
    )

    test.each(['/privacy', '/accessibility-statement', '/report-a-problem'])(
      'Should still open %s when GET /v1/me times out',
      async (url) => {
        const { jar } = await signIn(server)
        backendAnswer = () => {
          throw new DOMException('fake', 'TimeoutError')
        }

        const response = await get(jar, url)

        expect(response.statusCode).toBe(statusCodes.ok)
      }
    )

    test('Should log a warning with only a code when it cannot read the roles', async () => {
      const { jar } = await signIn(server)
      backendAnswer = () => answerWith(500, 'UNEXPECTED')

      await get(jar, '/cookies')

      expect(
        logged
          .filter(({ level }) => level === 'warn')
          .map(({ args }) => args[0])
      ).toContain(
        "The user's roles could not be read for the navigation (code: UNEXPECTED), so the page shows only the links everyone may see"
      )
    })

    test('Should read the roles as usual when the backend is up', async () => {
      const { jar } = await signIn(server)

      const response = await get(jar, '/cookies')

      expect(response.statusCode).toBe(statusCodes.ok)
      expect(meCalls()).toHaveLength(1)
    })

    test('Should still show the problem page on a page that needs sign-in', async () => {
      const { jar } = await signIn(server)
      backendAnswer = () => answerWith(500, 'UNEXPECTED')

      const response = await get(jar)

      expect(response.statusCode).toBe(statusCodes.serviceUnavailable)
    })
  })

  describe('When GET /v1/me fails', () => {
    test('Should show the problem page with status 403 and log a security event when the user has no catalogue role', async () => {
      backendAnswer = () =>
        new Response(...asFetchResponse(exampleResponse('/v1/me', 'get', 403)))
      const { jar } = await signIn(server)

      const response = await get(jar)

      expect(response.statusCode).toBe(statusCodes.forbidden)
      expect(cheerio.load(response.payload)('head > title').text()).toContain(
        problemTitle
      )
      const securityEvent = logged.find(({ args }) => args[0]?.event)
      expect(securityEvent.level).toBe('warn')
      expect(securityEvent.args[0].event).toMatchObject({
        action: 'catalogue-user-has-no-role',
        category: ['iam'],
        outcome: 'failure'
      })
    })

    test('Should ask the backend once for a minute, and log one security event, not one for every request', async () => {
      vi.useFakeTimers({ toFake: ['Date'] })
      vi.setSystemTime(new Date('2026-12-08T12:00:00Z'))
      backendAnswer = () =>
        new Response(...asFetchResponse(exampleResponse('/v1/me', 'get', 403)))
      const { jar } = await signIn(server)

      const first = await get(jar)
      vi.setSystemTime(new Date('2026-12-08T12:00:59Z'))
      const second = await get(jar)
      const third = await get(jar)

      expect(
        [first, second, third].map(({ statusCode }) => statusCode)
      ).toEqual([
        statusCodes.forbidden,
        statusCodes.forbidden,
        statusCodes.forbidden
      ])
      expect(meCalls()).toHaveLength(1)
      expect(logged.filter(({ args }) => args[0]?.event)).toHaveLength(1)
    })

    test('Should ask again after a minute, so a role given in Entra ID shows soon', async () => {
      vi.useFakeTimers({ toFake: ['Date'] })
      vi.setSystemTime(new Date('2026-12-08T12:00:00Z'))
      backendAnswer = () =>
        new Response(...asFetchResponse(exampleResponse('/v1/me', 'get', 403)))
      const { jar } = await signIn(server)
      await get(jar)
      backendAnswer = () => new Response(...meResponse(['DataSteward']))

      vi.setSystemTime(new Date('2026-12-08T12:01:00Z'))
      const response = await get(jar)

      expect(response.statusCode).toBe(statusCodes.ok)
      expect(meCalls()).toHaveLength(2)
    })

    test.each([
      ['a 500', 500, 'UNEXPECTED', statusCodes.serviceUnavailable],
      ['a 429', 429, 'TOO_MANY_REQUESTS', statusCodes.tooManyRequests]
    ])(
      'Should show the problem page for %s',
      async (_scenario, status, code, expected) => {
        backendAnswer = () =>
          new Response(
            JSON.stringify({
              errors: [{ status: String(status), code, title: 'Fake' }]
            }),
            { status, headers: { 'content-type': jsonApiMediaType } }
          )
        const { jar } = await signIn(server)

        const response = await get(jar)

        expect(response.statusCode).toBe(expected)
        expect(cheerio.load(response.payload)('head > title').text()).toContain(
          problemTitle
        )
      }
    )

    test('Should show the problem page when the answer fails its schema', async () => {
      backendAnswer = () =>
        new Response(JSON.stringify({ data: { type: 'signedInUsers' } }), {
          status: 200
        })
      const { jar } = await signIn(server)

      const response = await get(jar)

      expect(response.statusCode).toBe(statusCodes.badGateway)
    })

    test('Should send a user whose token the API refuses, long after signing in, to sign in again', async () => {
      const saveSession = vi.spyOn(server.userSessionCache, 'set')
      const { jar } = await signIn(server)
      const [sessionId, session] = saveSession.mock.calls[0]
      await server.userSessionCache.set(sessionId, {
        ...session,
        signedInAt: new Date(Date.now() - 30 * minuteMs).toISOString()
      })
      backendAnswer = () =>
        new Response(
          JSON.stringify({
            errors: [{ status: '401', title: 'Unauthorized' }]
          }),
          {
            status: 401
          }
        )

      const response = await get(jar)

      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(response.headers.location).toBe(
        `/auth/sign-in?next=${encodeURIComponent(capabilitiesPath)}`
      )
    })
  })
})
