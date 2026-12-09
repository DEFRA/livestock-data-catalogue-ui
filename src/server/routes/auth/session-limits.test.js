import { vi } from 'vitest'

import { config } from '#/config/config.js'
import { createServer } from '#/server/server.js'
import { statusCodes } from '#/server/common/constants/status-codes.js'
import {
  clearedCookieNames,
  cookieHeader,
  signIn,
  stubEntraId
} from '#/test-helpers/auth-flow.js'

const idleTtl = config.get('session.cache.ttl')
const absoluteTtl = config.get('session.absoluteTtl')
const oneHourMs = 60 * 60 * 1000

describe('Session limits', () => {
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

  /**
   * Signs in, then moves the sign-in time back in the saved session, as if
   * the user had signed in that long ago. The browser's cookie stays valid,
   * because it is renewed on every request.
   */
  async function signInAgo(agoMs) {
    const saveSession = vi.spyOn(server.userSessionCache, 'set')
    const { jar } = await signIn(server)
    const [sessionId, session] = saveSession.mock.calls[0]
    const signedInAt = new Date(Date.now() - agoMs).toISOString()
    await server.userSessionCache.set(sessionId, { ...session, signedInAt })
    saveSession.mockClear()

    return { jar, sessionId, saveSession }
  }

  test('are 4 hours idle and 21 hours at most', () => {
    expect(idleTtl).toBe(4 * oneHourMs)
    expect(absoluteTtl).toBe(21 * oneHourMs)
  })

  test('a new session is kept in the store for the idle limit', async () => {
    const saveSession = vi.spyOn(server.userSessionCache, 'set')

    await signIn(server)

    expect(saveSession).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ signedInAt: expect.any(String) }),
      idleTtl
    )
  })

  test('someone signed in for under 21 hours stays signed in', async () => {
    const { jar } = await signInAgo(absoluteTtl - oneHourMs)

    const response = await server.inject({
      method: 'GET',
      url: '/',
      headers: { cookie: cookieHeader(jar) }
    })

    expect(response.statusCode).toBe(statusCodes.ok)
  })

  test('someone signed in for over 21 hours is sent to sign in again, however active they are', async () => {
    const { jar, sessionId } = await signInAgo(absoluteTtl + 1000)

    const response = await server.inject({
      method: 'GET',
      url: '/',
      headers: { cookie: cookieHeader(jar) }
    })

    expect(response.statusCode).toBe(302)
    expect(response.headers.location).toBe('/auth/sign-in?next=%2F')
    expect(clearedCookieNames(response)).toContain(
      config.get('auth.sessionCookieName')
    )
    expect(await server.userSessionCache.get(sessionId)).toBeNull()
  })

  test('a session saved near its absolute end is kept only for the time left', async () => {
    const timeLeftMs = 30 * 60 * 1000
    const { jar, sessionId, saveSession } = await signInAgo(
      absoluteTtl - timeLeftMs
    )
    oidc.ensureValidToken.mockImplementation(() => ({
      refreshed: true,
      token: { accessToken: 'fake-refreshed-access-token' }
    }))

    const response = await server.inject({
      method: 'GET',
      url: '/',
      headers: { cookie: cookieHeader(jar) }
    })

    expect(response.statusCode).toBe(statusCodes.ok)
    // Once, when the token is refreshed, which is also the renewal: a request
    // that refreshed the token isn't saved a second time
    expect(saveSession).toHaveBeenCalledTimes(1)
    const [savedId, , ttl] = saveSession.mock.calls[0]
    expect(savedId).toBe(sessionId)
    expect(ttl).toBeGreaterThan(timeLeftMs - 5000)
    expect(ttl).toBeLessThanOrEqual(timeLeftMs)
  })

  test('a session with no sign-in time, saved before the absolute limit existed, is ended', async () => {
    const saveSession = vi.spyOn(server.userSessionCache, 'set')
    const { jar } = await signIn(server)
    const [sessionId, session] = saveSession.mock.calls[0]
    const { signedInAt: _signedInAt, ...oldSession } = session
    await server.userSessionCache.set(sessionId, oldSession)

    const response = await server.inject({
      method: 'GET',
      url: '/',
      headers: { cookie: cookieHeader(jar) }
    })

    expect(response.statusCode).toBe(302)
    expect(response.headers.location).toBe('/auth/sign-in?next=%2F')
  })
})
