import { vi } from 'vitest'

import { config } from '#/config/config.js'
import { createServer } from '#/server/server.js'
import {
  cookieHeader,
  postCallback,
  stubEntraId,
  storeCookies
} from '#/test-helpers/auth-flow.js'

const stateTtl = config.get('auth.stateTtl')
const oneSecondMs = 1000
const signInStateCookieName = 'hapi-auth-oidc'

describe('State kept before sign-in', () => {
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
    vi.useFakeTimers({ toFake: ['Date'] })
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  /**
   * Starts sign in and completes it `waitMs` later, then asks where to go.
   */
  async function signInAfterWaiting(returnPath, waitMs) {
    const jar = {}
    storeCookies(
      await server.inject({
        method: 'GET',
        url: `/auth/sign-in?next=${encodeURIComponent(returnPath)}`
      }),
      jar
    )

    vi.setSystemTime(Date.now() + waitMs)
    const callbackResponse = await postCallback(server)
    storeCookies(callbackResponse, jar)

    return server.inject({
      method: 'GET',
      url: callbackResponse.headers.location,
      headers: { cookie: cookieHeader(jar) }
    })
  }

  test('lasts 10 minutes', () => {
    expect(stateTtl).toBe(10 * 60 * oneSecondMs)
  })

  test('is kept in its own segment of the session cache, with the short time to live', async () => {
    const saveState = vi.spyOn(server.signInStateCache, 'set')

    await server.inject({ method: 'GET', url: '/auth/sign-in?next=%2Fcookies' })

    expect(saveState).toHaveBeenCalledTimes(1)
    expect(saveState.mock.calls[0][1]).toEqual({ returnPath: '/cookies' })
    expect(server.signInStateCache.rule.expiresIn).toBe(stateTtl)
    expect(server.signInStateCache.rule.expiresIn).toBeLessThan(
      config.get('session.cache.ttl')
    )
    expect(server.signInStateCache).not.toBe(server.userSessionCache)
  })

  test('returns the user to the page they asked for when they sign in within 10 minutes', async () => {
    const response = await signInAfterWaiting(
      '/cookies',
      stateTtl - oneSecondMs
    )

    expect(response.statusCode).toBe(302)
    expect(response.headers.location).toBe('/cookies')
  })

  test('has gone after 10 minutes, so the user goes to the home page', async () => {
    const response = await signInAfterWaiting(
      '/cookies',
      stateTtl + oneSecondMs
    )

    expect(response.statusCode).toBe(302)
    expect(response.headers.location).toBe('/')
  })

  test('can be used once, so replaying the sign-in does not return to the page again', async () => {
    const jar = {}
    storeCookies(
      await server.inject({
        method: 'GET',
        url: '/auth/sign-in?next=%2Fcookies'
      }),
      jar
    )
    storeCookies(await postCallback(server), jar)
    const sessionJar = { ...jar }
    const first = await server.inject({
      method: 'GET',
      url: '/auth/signed-in',
      headers: { cookie: cookieHeader(sessionJar) }
    })

    const second = await server.inject({
      method: 'GET',
      url: '/auth/signed-in',
      headers: { cookie: cookieHeader(sessionJar) }
    })

    expect(first.headers.location).toBe('/cookies')
    expect(second.headers.location).toBe('/')
  })

  test('only ever returns the user to a safe path', async () => {
    const response = await signInAfterWaiting('//evil.example', oneSecondMs)

    expect(response.headers.location).toBe('/')
  })

  test('sends the user to the home page when the state cannot be read from the cache', async () => {
    vi.spyOn(server.signInStateCache, 'get').mockRejectedValue(
      new Error('connection lost')
    )

    const response = await signInAfterWaiting('/cookies', oneSecondMs)

    expect(response.statusCode).toBe(302)
    expect(response.headers.location).toBe('/')
  })

  test('is not kept at all when the cache cannot be written, and sign in still starts', async () => {
    vi.spyOn(server.signInStateCache, 'set').mockRejectedValue(
      new Error('connection lost')
    )

    const response = await server.inject({
      method: 'GET',
      url: '/auth/sign-in?next=%2Fcookies'
    })

    expect(response.statusCode).toBe(302)
    expect(oidc.login).toHaveBeenCalledTimes(1)
  })

  test('gives the sign-in state cookie the same short life', () => {
    expect(server.states.cookies[signInStateCookieName].ttl).toBe(stateTtl)
  })
})
