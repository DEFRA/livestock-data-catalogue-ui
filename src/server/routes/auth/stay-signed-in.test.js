import { vi } from 'vitest'

import { config } from '#/config/config.js'
import { createServer } from '#/server/server.js'
import { statusCodes } from '#/server/common/constants/status-codes.js'
import {
  clearedCookieNames,
  cookieHeader,
  loadCrumb,
  setCookieNames,
  signIn,
  storeCookies,
  stubEntraId
} from '#/test-helpers/auth-flow.js'

const formContentType = 'application/x-www-form-urlencoded'
const idleTtl = config.get('session.cache.ttl')
const absoluteTtl = config.get('session.absoluteTtl')
const sessionCookieName = config.get('auth.sessionCookieName')
const oneMinuteMs = 60 * 1000
const extensions = 12

describe('Staying signed in', () => {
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

  function post(jar, payload = '') {
    return server.inject({
      method: 'POST',
      url: '/auth/stay-signed-in',
      headers: { cookie: cookieHeader(jar), 'content-type': formContentType },
      payload
    })
  }

  /** The page's own CSRF token, then "Stay signed in" with it */
  async function pressStaySignedIn(jar) {
    const { crumb } = await loadCrumb(server, '/', jar)
    const response = await post(jar, new URLSearchParams({ crumb }).toString())
    storeCookies(response, jar)

    return response
  }

  /** Moves the sign-in time back, as for someone who signed in that long ago */
  async function ageSession(sessionId, agoMs) {
    const session = await server.userSessionCache.get(sessionId)
    const signedInAt = new Date(Date.now() - agoMs).toISOString()
    await server.userSessionCache.set(sessionId, { ...session, signedInAt })
  }

  /** Signs in, then moves the sign-in time back */
  async function signInAgo(agoMs) {
    const saveSession = vi.spyOn(server.userSessionCache, 'set')
    const { jar } = await signIn(server)
    const [sessionId] = saveSession.mock.calls[0]
    await ageSession(sessionId, agoMs)
    saveSession.mockClear()

    return { jar, sessionId, saveSession }
  }

  test('needs the CSRF token: without it the request is refused, and the session is not extended', async () => {
    const { jar, saveSession } = await signInAgo(0)

    const response = await post(jar)

    expect(response.statusCode).toBe(statusCodes.forbidden)
    expect(saveSession).not.toHaveBeenCalled()
  })

  test('refuses a CSRF token that is not the one in the cookie, and does not extend the session', async () => {
    const { jar, saveSession } = await signInAgo(0)
    await loadCrumb(server, '/', jar)
    saveSession.mockClear()

    const response = await post(
      jar,
      new URLSearchParams({ crumb: 'another-fake-token' }).toString()
    )

    expect(response.statusCode).toBe(statusCodes.forbidden)
    expect(saveSession).not.toHaveBeenCalled()
  })

  test('with the token, answers 204 with nothing in it, and starts the idle time again', async () => {
    const { jar, sessionId, saveSession } = await signInAgo(0)
    await loadCrumb(server, '/', jar)
    saveSession.mockClear()

    const response = await pressStaySignedIn(jar)

    expect(response.statusCode).toBe(statusCodes.noContent)
    expect(response.payload).toBe('')
    expect(saveSession).toHaveBeenCalledWith(
      sessionId,
      expect.objectContaining({ signedInAt: expect.any(String) }),
      idleTtl
    )
  })

  test('sends the session cookie again, so the cookie lasts as long as the saved session', async () => {
    const { jar } = await signInAgo(0)

    const response = await pressStaySignedIn(jar)

    expect(setCookieNames(response)).toContain(sessionCookieName)
  })

  test('works at least 10 times in a row, each time with the page the user is on', async () => {
    const { jar, saveSession } = await signInAgo(0)
    const statuses = []

    for (let count = 0; count < extensions; count++) {
      saveSession.mockClear()
      const response = await pressStaySignedIn(jar)
      statuses.push(response.statusCode)
      expect(saveSession).toHaveBeenCalled()
      expect(saveSession.mock.calls.at(-1)[2]).toBe(idleTtl)
    }

    expect(statuses).toEqual(Array(extensions).fill(statusCodes.noContent))
  })

  test('never extends a session past the absolute limit: near the end it is kept only for the time left', async () => {
    const timeLeftMs = 30 * oneMinuteMs
    const { jar, sessionId, saveSession } = await signInAgo(
      absoluteTtl - timeLeftMs
    )

    const response = await pressStaySignedIn(jar)

    expect(response.statusCode).toBe(statusCodes.noContent)
    const [savedId, , ttl] = saveSession.mock.calls.at(-1)
    expect(savedId).toBe(sessionId)
    expect(ttl).toBeGreaterThan(timeLeftMs - 5 * oneMinuteMs)
    expect(ttl).toBeLessThanOrEqual(timeLeftMs)
  })

  test('does not keep a session that has reached the absolute limit: the user is signed out', async () => {
    const { jar, sessionId, saveSession } = await signInAgo(0)
    const { crumb } = await loadCrumb(server, '/', jar)
    await ageSession(sessionId, absoluteTtl + 1000)
    saveSession.mockClear()

    const response = await post(jar, new URLSearchParams({ crumb }).toString())

    expect(response.statusCode).toBe(statusCodes.unauthorized)
    expect(saveSession).not.toHaveBeenCalled()
    expect(clearedCookieNames(response)).toContain(sessionCookieName)
    expect(await server.userSessionCache.get(sessionId)).toBeNull()
  })

  test('answers 401 when the session has been ended since the request began, and does not bring it back', async () => {
    const { jar, sessionId, saveSession } = await signInAgo(0)
    const { crumb } = await loadCrumb(server, '/', jar)
    saveSession.mockClear()
    const readSession = server.userSessionCache.get.bind(
      server.userSessionCache
    )
    // The first read checks the session, the second is just before the write
    vi.spyOn(server.userSessionCache, 'get')
      .mockImplementationOnce((id) => readSession(id))
      .mockImplementationOnce(async (id) => {
        await server.userSessionCache.drop(id)
        return readSession(id)
      })

    const response = await post(jar, new URLSearchParams({ crumb }).toString())

    expect(response.statusCode).toBe(statusCodes.unauthorized)
    expect(saveSession).not.toHaveBeenCalled()
    expect(await readSession(sessionId)).toBeNull()
  })

  test('answers 503, so the page says it could not keep the user signed in, when the session cannot be saved', async () => {
    const { jar, saveSession } = await signInAgo(0)
    const { crumb } = await loadCrumb(server, '/', jar)
    saveSession.mockClear()
    saveSession.mockRejectedValue(
      Object.assign(new Error('fake-secret-detail'), { code: 'ECONNRESET' })
    )

    const response = await post(jar, new URLSearchParams({ crumb }).toString())

    expect(response.statusCode).toBe(statusCodes.serviceUnavailable)
    expect(response.payload).toBe('')
  })

  test('answers 401, so the page goes to the signed out page, when there is no session', async () => {
    const jar = {}
    const { crumb } = await loadCrumb(server, '/auth/sign-out', jar)

    const response = await post(jar, new URLSearchParams({ crumb }).toString())

    expect(response.statusCode).toBe(statusCodes.unauthorized)
    expect(response.payload).toBe('')
  })

  test('refuses a form with any other field, so nothing is read from it, and does not extend the session', async () => {
    const { jar, saveSession } = await signInAgo(0)
    const { crumb } = await loadCrumb(server, '/', jar)
    saveSession.mockClear()

    const response = await post(
      jar,
      new URLSearchParams({ crumb, other: 'fake-value' }).toString()
    )

    expect(response.statusCode).toBe(statusCodes.badRequest)
    expect(saveSession).not.toHaveBeenCalled()
  })

  test('is a POST only: a GET is not found, so a link or an image from another site cannot extend a session', async () => {
    const { jar, saveSession } = await signInAgo(0)

    const response = await server.inject({
      method: 'GET',
      url: '/auth/stay-signed-in',
      headers: { cookie: cookieHeader(jar) }
    })

    expect(response.statusCode).toBe(statusCodes.notFound)
    expect(saveSession).not.toHaveBeenCalled()
  })
})
