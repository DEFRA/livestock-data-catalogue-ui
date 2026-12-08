import { vi } from 'vitest'

import { createUserSession, validateUserSession } from './user-session.js'

describe('#validateUserSession', () => {
  test('treats a session cookie with no session ID as signed out', async () => {
    const getSession = vi.fn()
    const request = { server: { userSessionCache: { get: getSession } } }

    const result = await validateUserSession(request, {})

    expect(result).toEqual({ isValid: false })
    expect(getSession).not.toHaveBeenCalled()
  })

  test('treats the user as signed out, and logs it without the session ID, when the session store cannot be read', async () => {
    const logError = vi.fn()
    const request = {
      server: {
        userSessionCache: {
          get: vi.fn().mockRejectedValue(new Error('connection lost'))
        }
      },
      logger: { error: logError }
    }

    const result = await validateUserSession(request, {
      sessionId: 'fake-session-id'
    })

    expect(result).toEqual({ isValid: false })
    expect(logError).toHaveBeenCalledWith(
      'Could not read the session store, so the user is treated as signed out: connection lost'
    )
  })
})

describe('#createUserSession', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  test('keeps the user, the tokens and the expiry, and no roles, even when the ID token has roles', () => {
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
      expiresAt: '2026-01-01T10:00:00.000Z'
    })
  })
})

describe('#validateUserSession with a refreshed token', () => {
  test('drops roles saved in the session before roles were removed', async () => {
    const set = vi.fn()
    const request = {
      server: {
        userSessionCache: {
          get: vi
            .fn()
            .mockResolvedValue({ id: 'fake-user-id', roles: ['DataSteward'] }),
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
          get: vi.fn().mockResolvedValue({ id: 'fake-user-id' }),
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
      accessToken: 'fake-refreshed-access-token'
    })
    expect(result.credentials).not.toHaveProperty('roles')
    expect(set).toHaveBeenCalledWith('fake-session-id', result.credentials)
  })
})
