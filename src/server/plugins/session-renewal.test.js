import { vi } from 'vitest'

import { config } from '#/config/config.js'
import { createServer } from '#/server/server.js'
import { statusCodes } from '#/server/common/constants/status-codes.js'
import { createAddress } from '#/server/routes/manage/manage-paths.js'
import {
  cookieHeader,
  loadCrumb,
  signIn,
  stubEntraId
} from '#/test-helpers/auth-flow.js'

const formContentType = 'application/x-www-form-urlencoded'
const idleTtl = config.get('session.cache.ttl')
const absoluteTtl = config.get('session.absoluteTtl')
const oneMinuteMs = 60 * 1000

describe('Starting the idle time again (session renewal)', () => {
  let server
  let oidc

  beforeAll(async () => {
    server = await createServer()
    await server.initialize()
    oidc = server.plugins['hapi-auth-oidc'].oidc
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  beforeEach(() => {
    stubEntraId(oidc)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  /** Signs in, then watches what is saved to the session store */
  async function signedIn() {
    const saveSession = vi.spyOn(server.userSessionCache, 'set')
    const { jar } = await signIn(server)
    const [sessionId] = saveSession.mock.calls[0]
    saveSession.mockClear()

    return { jar, sessionId, saveSession }
  }

  function get(jar, url) {
    return server.inject({
      method: 'GET',
      url,
      headers: { cookie: cookieHeader(jar) }
    })
  }

  function post(jar, url, fields) {
    return server.inject({
      method: 'POST',
      url,
      headers: { cookie: cookieHeader(jar), 'content-type': formContentType },
      payload: new URLSearchParams(fields).toString()
    })
  }

  describe('An accepted request', () => {
    test('saves the session again for the idle limit', async () => {
      const { jar, sessionId, saveSession } = await signedIn()

      const response = await get(jar, '/')

      expect(response.statusCode).toBe(statusCodes.ok)
      expect(saveSession).toHaveBeenCalledTimes(1)
      expect(saveSession).toHaveBeenCalledWith(
        sessionId,
        expect.objectContaining({ signedInAt: expect.any(String) }),
        idleTtl
      )
    })

    test('saves a form with the CSRF token that the page accepts', async () => {
      const { jar, saveSession } = await signedIn()
      const { crumb } = await loadCrumb(server, '/auth/sign-out', jar)
      saveSession.mockClear()

      const response = await post(jar, '/auth/stay-signed-in', { crumb })

      expect(response.statusCode).toBe(statusCodes.noContent)
      expect(saveSession).toHaveBeenCalledTimes(1)
    })

    test('keeps it only for the time left before the absolute end, when that is nearer', async () => {
      const timeLeftMs = 30 * oneMinuteMs
      const { jar, sessionId, saveSession } = await signedIn()
      const session = await server.userSessionCache.get(sessionId)
      await server.userSessionCache.set(sessionId, {
        ...session,
        signedInAt: new Date(
          Date.now() - absoluteTtl + timeLeftMs
        ).toISOString()
      })
      saveSession.mockClear()

      await get(jar, '/')

      const [, , ttl] = saveSession.mock.calls[0]
      expect(ttl).toBeGreaterThan(timeLeftMs - 5 * oneMinuteMs)
      expect(ttl).toBeLessThanOrEqual(timeLeftMs)
    })
  })

  describe('A refused request', () => {
    test('with no CSRF token leaves the session as it was', async () => {
      const { jar, saveSession } = await signedIn()

      const response = await post(jar, '/auth/stay-signed-in', {})

      expect(response.statusCode).toBe(statusCodes.forbidden)
      expect(saveSession).not.toHaveBeenCalled()
    })

    test('with a form that has fields the page does not have leaves the session as it was', async () => {
      const { jar, saveSession } = await signedIn()
      const { crumb } = await loadCrumb(server, createAddress, jar)
      saveSession.mockClear()

      const response = await post(jar, createAddress, {
        crumb,
        notAField: 'fake-value'
      })

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(saveSession).not.toHaveBeenCalled()
    })

    test('for an address that is not a page leaves the session as it was', async () => {
      const { jar, saveSession } = await signedIn()

      const response = await get(jar, '/no-such-page')

      expect(response.statusCode).toBe(statusCodes.notFound)
      expect(saveSession).not.toHaveBeenCalled()
    })

    test('for a page the user may not use, which is "Page not found" for them, leaves the session as it was', async () => {
      const { jar, saveSession } = await signedIn()

      const response = await get(jar, '/admin/organisations')

      expect(response.statusCode).toBe(statusCodes.notFound)
      expect(saveSession).not.toHaveBeenCalled()
    })
  })

  test('does nothing for someone who is not signed in', async () => {
    const saveSession = vi.spyOn(server.userSessionCache, 'set')

    const response = await server.inject({ method: 'GET', url: '/cookies' })

    expect(response.statusCode).toBe(statusCodes.ok)
    expect(saveSession).not.toHaveBeenCalled()
  })
})
