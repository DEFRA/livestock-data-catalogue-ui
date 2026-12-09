import { vi } from 'vitest'

import { config } from '#/config/config.js'
import {
  createUserSession,
  renewal,
  renewUserSession,
  validateUserSession
} from './user-session.js'

const absoluteTtl = config.get('session.absoluteTtl')
const idleTtl = config.get('session.cache.ttl')
const oneHourMs = 60 * 60 * 1000

describe('#validateUserSession', () => {
  test('treats a session cookie with no session ID as signed out', async () => {
    const getSession = vi.fn()
    const request = { server: { userSessionCache: { get: getSession } } }

    const result = await validateUserSession(request, {})

    expect(result).toEqual({ isValid: false })
    expect(getSession).not.toHaveBeenCalled()
  })

  test('treats the user as signed out, and logs only a code, when the session store cannot be read', async () => {
    const logError = vi.fn()
    const request = {
      server: {
        userSessionCache: {
          get: vi.fn().mockRejectedValue(
            Object.assign(new Error('connection lost: fake-secret-detail'), {
              code: 'ECONNRESET'
            })
          )
        }
      },
      logger: { error: logError }
    }

    const result = await validateUserSession(request, {
      sessionId: 'fake-session-id'
    })

    expect(result).toEqual({ isValid: false })
    expect(logError).toHaveBeenCalledWith(
      'Could not read the session store, so the user is treated as signed out (code: ECONNRESET)'
    )
    expect(logError.mock.calls[0][0]).not.toContain('fake-secret-detail')
    expect(logError.mock.calls[0][0]).not.toContain('fake-session-id')
  })

  describe('Keeping a session that is being used', () => {
    function usedRequest(signedInAt, { refreshed = false } = {}) {
      const saved = {
        id: 'fake-user-id',
        accessToken: 'fake-access-token',
        refreshToken: 'fake-refresh-token',
        signedInAt
      }
      return {
        saved,
        request: {
          server: {
            userSessionCache: {
              get: vi.fn().mockResolvedValue(saved),
              set: vi.fn().mockResolvedValue(undefined),
              drop: vi.fn()
            }
          },
          ensureValidToken: vi.fn().mockResolvedValue({
            refreshed,
            token: { accessToken: 'fake-new-access-token' }
          }),
          logger: { warn: vi.fn(), error: vi.fn() }
        }
      }
    }

    test('does not save a session that needs no new token, because only an accepted request starts the idle time again', async () => {
      const { request, saved } = usedRequest(new Date().toISOString())

      const result = await validateUserSession(request, {
        sessionId: 'fake-session-id'
      })

      expect(result).toEqual({ isValid: true, credentials: saved })
      expect(request.server.userSessionCache.set).not.toHaveBeenCalled()
    })

    test('never keeps a session whose token was refreshed past the absolute end, when that is nearer than the idle limit', async () => {
      const timeLeftMs = 30 * 60 * 1000
      const { request } = usedRequest(
        new Date(Date.now() - absoluteTtl + timeLeftMs).toISOString(),
        { refreshed: true }
      )

      await validateUserSession(request, { sessionId: 'fake-session-id' })

      const [, , ttl] = request.server.userSessionCache.set.mock.calls[0]
      expect(ttl).toBeGreaterThan(timeLeftMs - 5000)
      expect(ttl).toBeLessThanOrEqual(timeLeftMs)
    })

    test('saves a session whose token was refreshed once, with the new tokens, for the idle limit', async () => {
      const { request } = usedRequest(new Date().toISOString(), {
        refreshed: true
      })

      const result = await validateUserSession(request, {
        sessionId: 'fake-session-id'
      })

      expect(request.server.userSessionCache.set).toHaveBeenCalledTimes(1)
      expect(result.credentials.accessToken).toBe('fake-new-access-token')
      expect(request.server.userSessionCache.set).toHaveBeenCalledWith(
        'fake-session-id',
        result.credentials,
        idleTtl
      )
    })

    test('signs the user out when a refreshed token cannot be saved, because the next request would use the old one', async () => {
      const { request } = usedRequest(new Date().toISOString(), {
        refreshed: true
      })
      request.server.userSessionCache.set.mockRejectedValue(
        Object.assign(new Error('fake-secret-detail'), { code: 'ECONNRESET' })
      )

      const result = await validateUserSession(request, {
        sessionId: 'fake-session-id'
      })

      expect(result).toEqual({ isValid: false })
      expect(request.logger.warn).toHaveBeenCalledWith(
        'Access token refresh failed, so the user has been signed out (code: ECONNRESET)'
      )
    })
  })

  describe('Starting the idle time again after an accepted request', () => {
    const twoMinutesMs = 2 * 60 * 1000

    function acceptedRequest(
      signedInAt,
      renewedAt = Date.now() - twoMinutesMs
    ) {
      const credentials = { id: 'fake-user-id', signedInAt, renewedAt }
      const stored = { id: 'fake-user-id', signedInAt, accessToken: 'fake-new' }
      return {
        stored,
        request: {
          auth: {
            credentials,
            artifacts: { sessionId: 'fake-session-id' }
          },
          server: {
            userSessionCache: {
              get: vi.fn().mockResolvedValue(stored),
              set: vi.fn().mockResolvedValue(undefined)
            }
          },
          logger: { warn: vi.fn() }
        }
      }
    }

    test('saves the session as it is in the store now, for the idle limit, with the time it was renewed', async () => {
      const { request, stored } = acceptedRequest(new Date().toISOString())
      const before = Date.now()

      const result = await renewUserSession(request)

      expect(result).toBe(renewal.renewed)
      expect(request.server.userSessionCache.get).toHaveBeenCalledWith(
        'fake-session-id'
      )
      const [id, saved, ttl] = request.server.userSessionCache.set.mock.calls[0]
      expect(id).toBe('fake-session-id')
      expect(saved).toEqual({ ...stored, renewedAt: expect.any(Number) })
      expect(saved.renewedAt).toBeGreaterThanOrEqual(before)
      expect(ttl).toBe(idleTtl)
    })

    test('never keeps it past the absolute end, when that is nearer than the idle limit', async () => {
      const timeLeftMs = 30 * 60 * 1000
      const { request } = acceptedRequest(
        new Date(Date.now() - absoluteTtl + timeLeftMs).toISOString()
      )

      await renewUserSession(request)

      const [, , ttl] = request.server.userSessionCache.set.mock.calls[0]
      expect(ttl).toBeGreaterThan(timeLeftMs - 5000)
      expect(ttl).toBeLessThanOrEqual(timeLeftMs)
    })

    test('does not save it again within a minute of the last time, to spare Redis a write', async () => {
      const { request } = acceptedRequest(
        new Date().toISOString(),
        Date.now() - 59 * 1000
      )

      const result = await renewUserSession(request)

      expect(result).toBe(renewal.recent)
      expect(request.server.userSessionCache.get).not.toHaveBeenCalled()
      expect(request.server.userSessionCache.set).not.toHaveBeenCalled()
    })

    test.each([
      ['a minute ago', Date.now() - 60 * 1000],
      ['never, as sessions saved before it was recorded', undefined],
      ['not a number', '2026-01-01'],
      ['in the future, as a clock that went back would say', Date.now() + 5000]
    ])('saves it when it was last renewed %s', async (_when, renewedAt) => {
      const { request } = acceptedRequest(new Date().toISOString(), renewedAt)

      const result = await renewUserSession(request)

      expect(result).toBe(renewal.renewed)
    })

    test('saves it at once when asked to, as for "Stay signed in", although it was renewed a second ago', async () => {
      const { request } = acceptedRequest(
        new Date().toISOString(),
        Date.now() - 1000
      )

      const result = await renewUserSession(request, { force: true })

      expect(result).toBe(renewal.renewed)
      expect(request.server.userSessionCache.set).toHaveBeenCalledTimes(1)
    })

    test('does not bring back a session that has gone from the store since the request began, as when the user signed out in another tab', async () => {
      const { request } = acceptedRequest(new Date().toISOString())
      request.server.userSessionCache.get.mockResolvedValue(null)

      const result = await renewUserSession(request)

      expect(result).toBe(renewal.gone)
      expect(request.server.userSessionCache.set).not.toHaveBeenCalled()
    })

    test('does not save a session that has reached its absolute end since the request began', async () => {
      const { request } = acceptedRequest(new Date().toISOString())
      request.server.userSessionCache.get.mockResolvedValue({
        id: 'fake-user-id',
        signedInAt: new Date(Date.now() - absoluteTtl - 1000).toISOString()
      })

      const result = await renewUserSession(request)

      expect(result).toBe(renewal.gone)
      expect(request.server.userSessionCache.set).not.toHaveBeenCalled()
    })

    test('keeps the user signed in, and logs a warning with a code only, when the store cannot be written', async () => {
      const { request } = acceptedRequest(new Date().toISOString())
      request.server.userSessionCache.set.mockRejectedValue(
        Object.assign(new Error('fake-secret-detail'), { code: 'ECONNRESET' })
      )

      const result = await renewUserSession(request)

      expect(result).toBe(renewal.failed)
      expect(request.logger.warn).toHaveBeenCalledWith(
        'The session could not be renewed, so its idle time was not restarted (code: ECONNRESET)'
      )
      const [message] = request.logger.warn.mock.calls[0]
      expect(message).not.toContain('fake-secret-detail')
      expect(message).not.toContain('fake-session-id')
      expect(message).not.toContain('fake-new')
    })

    test('keeps the user signed in, and logs the same fixed warning, when the store cannot be read', async () => {
      const { request } = acceptedRequest(new Date().toISOString())
      request.server.userSessionCache.get.mockRejectedValue(
        Object.assign(new Error('fake-secret-detail'), { code: 'ETIMEDOUT' })
      )

      const result = await renewUserSession(request)

      expect(result).toBe(renewal.failed)
      expect(request.logger.warn).toHaveBeenCalledWith(
        'The session could not be renewed, so its idle time was not restarted (code: ETIMEDOUT)'
      )
      expect(request.server.userSessionCache.set).not.toHaveBeenCalled()
    })

    test.each([
      [
        'credentials injected in a test, with no session ID',
        { credentials: {} }
      ],
      [
        'no credentials',
        { credentials: null, artifacts: { sessionId: 'fake-session-id' } }
      ]
    ])('does nothing with %s', async (_scenario, auth) => {
      const { request } = acceptedRequest(new Date().toISOString())
      request.auth = auth

      const result = await renewUserSession(request)

      expect(result).toBe(renewal.skipped)
      expect(request.server.userSessionCache.set).not.toHaveBeenCalled()
    })
  })

  describe('When the access token cannot be refreshed', () => {
    function failingRequest(error) {
      return {
        server: {
          userSessionCache: {
            get: vi.fn().mockResolvedValue({
              id: 'fake-user-id',
              signedInAt: new Date().toISOString()
            }),
            drop: vi.fn()
          }
        },
        ensureValidToken: vi.fn().mockRejectedValue(error),
        logger: { warn: vi.fn(), error: vi.fn() }
      }
    }

    test('signs the user out, and logs a fixed reason and the error code from Entra ID, never the message', async () => {
      const request = failingRequest(
        Object.assign(
          new Error('AADSTS70008: fake-secret-detail, Trace ID: fake-trace'),
          { error: 'invalid_grant' }
        )
      )

      const result = await validateUserSession(request, {
        sessionId: 'fake-session-id'
      })

      expect(result).toEqual({ isValid: false })
      expect(request.server.userSessionCache.drop).toHaveBeenCalledWith(
        'fake-session-id'
      )
      expect(request.logger.warn).toHaveBeenCalledWith(
        'Access token refresh failed, so the user has been signed out (code: invalid_grant)'
      )
    })

    test('logs "unknown" when the error has no code that is safe to log', async () => {
      const request = failingRequest(
        Object.assign(new Error('fake-secret-detail'), {
          error: 'fake secret detail with spaces',
          name: 'fake secret name'
        })
      )

      await validateUserSession(request, { sessionId: 'fake-session-id' })

      expect(request.logger.warn).toHaveBeenCalledWith(
        'Access token refresh failed, so the user has been signed out (code: unknown)'
      )
    })
  })
})

describe('#createUserSession', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  test('keeps the user, the tokens, the expiry and when they signed in, and no roles, even when the ID token has roles', () => {
    vi.useFakeTimers({ now: new Date('2026-01-01T09:00:00.000Z') })

    const userSession = createUserSession({
      accessToken: 'fake-access-token',
      refreshToken: 'fake-refresh-token',
      expiresIn: 3600,
      claims: {
        oid: 'fake-user-id',
        name: 'Test User',
        preferred_username: 'test.user@example.gov.uk',
        roles: ['DataSteward'],
        login_hint: 'fake-login-hint'
      }
    })

    expect(userSession).toEqual({
      id: 'fake-user-id',
      displayName: 'Test User',
      email: 'test.user@example.gov.uk',
      loginHint: 'fake-login-hint',
      accessToken: 'fake-access-token',
      refreshToken: 'fake-refresh-token',
      expiresAt: '2026-01-01T10:00:00.000Z',
      signedInAt: '2026-01-01T09:00:00.000Z',
      renewedAt: new Date('2026-01-01T09:00:00.000Z').getTime()
    })
  })
})

describe('#validateUserSession with the absolute session limit', () => {
  const signedInAt = '2026-01-01T00:00:00.000Z'
  const absoluteEnd = new Date(signedInAt).getTime() + absoluteTtl

  function requestFor(userSession, overrides = {}) {
    return {
      server: {
        userSessionCache: {
          get: vi.fn().mockResolvedValue(userSession),
          set: vi.fn(),
          drop: vi.fn()
        }
      },
      ensureValidToken: vi.fn().mockResolvedValue({ refreshed: false }),
      logger: { warn: vi.fn(), error: vi.fn() },
      ...overrides
    }
  }

  afterEach(() => {
    vi.useRealTimers()
  })

  test('keeps a session that is a moment short of the limit', async () => {
    vi.useFakeTimers({ now: absoluteEnd - 1 })
    const request = requestFor({ id: 'fake-user-id', signedInAt })

    const result = await validateUserSession(request, {
      sessionId: 'fake-session-id'
    })

    expect(result.isValid).toBe(true)
    expect(request.server.userSessionCache.drop).not.toHaveBeenCalled()
  })

  test.each([
    ['exactly at the limit', 0],
    ['a moment past the limit', 1],
    ['a day past the limit', 24 * 60 * 60 * 1000]
  ])(
    'ends a session that is %s, however active the user is, without asking for new tokens',
    async (_scenario, pastLimitMs) => {
      vi.useFakeTimers({ now: absoluteEnd + pastLimitMs })
      const request = requestFor({ id: 'fake-user-id', signedInAt })

      const result = await validateUserSession(request, {
        sessionId: 'fake-session-id'
      })

      expect(result).toEqual({ isValid: false })
      expect(request.ensureValidToken).not.toHaveBeenCalled()
      expect(request.server.userSessionCache.drop).toHaveBeenCalledWith(
        'fake-session-id'
      )
      expect(request.logger.warn).toHaveBeenCalledWith(
        'The session reached its absolute limit, so the user has been signed out'
      )
    }
  )

  test.each([
    ['no sign-in time', {}],
    ['a sign-in time that is not text', { signedInAt: 1767225600000 }],
    ['a sign-in time that is not a date', { signedInAt: 'not a date' }],
    ['an empty sign-in time', { signedInAt: '' }]
  ])('fails closed and ends a session with %s', async (_scenario, fields) => {
    vi.useFakeTimers({ now: absoluteEnd - 1000 })
    const request = requestFor({ id: 'fake-user-id', ...fields })

    const result = await validateUserSession(request, {
      sessionId: 'fake-session-id'
    })

    expect(result).toEqual({ isValid: false })
    expect(request.ensureValidToken).not.toHaveBeenCalled()
    expect(request.server.userSessionCache.drop).toHaveBeenCalledWith(
      'fake-session-id'
    )
  })

  test('treats a sign-in time in the future as the start of the absolute limit, never longer', async () => {
    vi.useFakeTimers({ now: new Date(signedInAt).getTime() })
    const request = requestFor(
      { id: 'fake-user-id', signedInAt: '2026-06-01T00:00:00.000Z' },
      {
        ensureValidToken: vi.fn().mockResolvedValue({
          refreshed: true,
          token: { accessToken: 'fake-refreshed-access-token' }
        })
      }
    )

    await validateUserSession(request, { sessionId: 'fake-session-id' })

    expect(request.server.userSessionCache.set).toHaveBeenCalledWith(
      'fake-session-id',
      expect.any(Object),
      idleTtl
    )
  })

  test('still signs the user out when the ended session cannot be deleted, without printing the failure details', async () => {
    vi.useFakeTimers({ now: absoluteEnd })
    const request = requestFor({ id: 'fake-user-id', signedInAt })
    request.server.userSessionCache.drop.mockRejectedValue(
      new Error('connection lost: fake-secret-detail')
    )

    const result = await validateUserSession(request, {
      sessionId: 'fake-session-id'
    })

    expect(result).toEqual({ isValid: false })
    expect(request.logger.error).toHaveBeenCalledTimes(1)
    expect(request.logger.error.mock.calls[0][0]).not.toContain(
      'fake-secret-detail'
    )
  })

  describe('When a refreshed session is saved', () => {
    function refreshingRequest(userSession) {
      return requestFor(userSession, {
        ensureValidToken: vi.fn().mockResolvedValue({
          refreshed: true,
          token: { accessToken: 'fake-refreshed-access-token' }
        })
      })
    }

    test('keeps it for the idle limit when the absolute end is further away', async () => {
      vi.useFakeTimers({ now: new Date(signedInAt).getTime() + oneHourMs })
      const request = refreshingRequest({ id: 'fake-user-id', signedInAt })

      await validateUserSession(request, { sessionId: 'fake-session-id' })

      expect(request.server.userSessionCache.set).toHaveBeenCalledWith(
        'fake-session-id',
        expect.objectContaining({ signedInAt }),
        idleTtl
      )
    })

    test('keeps it only for the time left when the absolute end is nearer than the idle limit', async () => {
      const timeLeftMs = 90 * 60 * 1000
      vi.useFakeTimers({ now: absoluteEnd - timeLeftMs })
      const request = refreshingRequest({ id: 'fake-user-id', signedInAt })

      await validateUserSession(request, { sessionId: 'fake-session-id' })

      expect(request.server.userSessionCache.set).toHaveBeenCalledWith(
        'fake-session-id',
        expect.objectContaining({ signedInAt }),
        timeLeftMs
      )
    })

    test('keeps it for the whole idle limit when the time left is exactly that', async () => {
      vi.useFakeTimers({ now: absoluteEnd - idleTtl })
      const request = refreshingRequest({ id: 'fake-user-id', signedInAt })

      await validateUserSession(request, { sessionId: 'fake-session-id' })

      expect(request.server.userSessionCache.set).toHaveBeenCalledWith(
        'fake-session-id',
        expect.any(Object),
        idleTtl
      )
    })
  })
})

describe('#validateUserSession with a refreshed token', () => {
  const signedInAt = new Date().toISOString()

  test('drops roles saved in the session before roles were removed', async () => {
    const set = vi.fn()
    const request = {
      server: {
        userSessionCache: {
          get: vi.fn().mockResolvedValue({
            id: 'fake-user-id',
            signedInAt,
            roles: ['DataSteward']
          }),
          set
        }
      },
      ensureValidToken: vi.fn().mockResolvedValue({
        refreshed: true,
        token: { accessToken: 'fake-refreshed-access-token' }
      })
    }

    const result = await validateUserSession(request, {
      sessionId: 'fake-session-id'
    })

    expect(result.credentials).toMatchObject({ id: 'fake-user-id' })
    expect(result.credentials).not.toHaveProperty('roles')
    expect(set.mock.calls[0][1]).not.toHaveProperty('roles')
  })

  test('keeps no roles from the new ID token', async () => {
    const set = vi.fn()
    const request = {
      server: {
        userSessionCache: {
          get: vi.fn().mockResolvedValue({ id: 'fake-user-id', signedInAt }),
          set
        }
      },
      ensureValidToken: vi.fn().mockResolvedValue({
        refreshed: true,
        token: {
          accessToken: 'fake-refreshed-access-token',
          claims: { oid: 'fake-user-id', roles: ['DataOwner'] }
        }
      })
    }

    const result = await validateUserSession(request, {
      sessionId: 'fake-session-id'
    })

    expect(result.isValid).toBe(true)
    expect(result.credentials).toMatchObject({
      id: 'fake-user-id',
      accessToken: 'fake-refreshed-access-token',
      signedInAt
    })
    expect(result.credentials).not.toHaveProperty('roles')
    expect(set).toHaveBeenCalledWith(
      'fake-session-id',
      result.credentials,
      expect.any(Number)
    )
  })
})
