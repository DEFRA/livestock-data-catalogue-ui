import { vi } from 'vitest'

import { statusCodes } from '#/server/common/constants/status-codes.js'
import { errorFromResponse } from './errors.js'
import { respondToCatalogueApiError } from './error-response.js'

const continueSignal = Symbol('continue')

function fakeToolkit() {
  const redirect = vi.fn(() => ({
    code: vi.fn((statusCode) => ({ redirected: true, statusCode }))
  }))
  return { continue: continueSignal, redirect }
}

function fakeRequest(response, overrides = {}) {
  return {
    response,
    method: 'get',
    path: '/test-api/read',
    url: { search: '' },
    route: { path: '/test-api/read' },
    auth: {
      credentials: { signedInAt: '2026-12-08T08:00:00.000Z' },
      artifacts: { sessionId: 'fake-session-id' }
    },
    sessionCookie: { clear: vi.fn() },
    server: { userSessionCache: { drop: vi.fn() } },
    logger: { error: vi.fn(), warn: vi.fn() },
    ...overrides
  }
}

describe('#respondToCatalogueApiError', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-08T12:00:00Z'))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  test('Should leave everything that is not an API error alone', async () => {
    const h = fakeToolkit()

    expect(
      await respondToCatalogueApiError(fakeRequest(new Error('x')), h)
    ).toBe(continueSignal)
    expect(
      await respondToCatalogueApiError(fakeRequest({ variety: 'view' }), h)
    ).toBe(continueSignal)
  })

  test.each([
    ['no sign-in time', undefined],
    ['a sign-in time that is not a date', 'yesterday-ish'],
    ['a sign-in time that is not text', 1_765_000_000_000],
    ['a sign-in time in the future', '2026-12-08T13:00:00.000Z']
  ])(
    'Should not send a user round again when the session has %s, because it fails closed',
    async (_scenario, signedInAt) => {
      const error = errorFromResponse(401, 'GET', [])
      const request = fakeRequest(error, {
        auth: { credentials: { signedInAt } }
      })

      const result = await respondToCatalogueApiError(request, fakeToolkit())

      expect(result).toBe(continueSignal)
      expect(error.output.statusCode).toBe(statusCodes.serviceUnavailable)
      expect(request.sessionCookie.clear).not.toHaveBeenCalled()
      expect(request.logger.error).toHaveBeenCalled()
    }
  )

  test('Should not send a user round again when the request has no credentials at all', async () => {
    const error = errorFromResponse(401, 'GET', [])
    const request = fakeRequest(error, { auth: {} })

    await respondToCatalogueApiError(request, fakeToolkit())

    expect(error.output.statusCode).toBe(statusCodes.serviceUnavailable)
  })

  test('Should clear the cookie even when there is no session ID to drop', async () => {
    const error = errorFromResponse(401, 'GET', [])
    const request = fakeRequest(error, {
      auth: { credentials: { signedInAt: '2026-12-08T08:00:00.000Z' } }
    })

    const result = await respondToCatalogueApiError(request, fakeToolkit())

    expect(result).toEqual({
      redirected: true,
      statusCode: statusCodes.seeOther
    })
    expect(request.sessionCookie.clear).toHaveBeenCalledTimes(1)
    expect(request.server.userSessionCache.drop).not.toHaveBeenCalled()
  })

  test('Should drop the session from the store', async () => {
    const error = errorFromResponse(401, 'GET', [])
    const request = fakeRequest(error)

    await respondToCatalogueApiError(request, fakeToolkit())

    expect(request.server.userSessionCache.drop).toHaveBeenCalledWith(
      'fake-session-id'
    )
  })

  test('Should still send the user to sign in when the session store cannot be reached', async () => {
    const error = errorFromResponse(401, 'GET', [])
    const request = fakeRequest(error)
    request.server.userSessionCache.drop.mockRejectedValue(
      Object.assign(new Error('fake-secret-detail'), { code: 'ECONNRESET' })
    )

    const result = await respondToCatalogueApiError(request, fakeToolkit())

    expect(result.redirected).toBe(true)
    expect(JSON.stringify(request.logger.error.mock.calls)).not.toContain(
      'fake-secret-detail'
    )
  })

  test('Should not log a 403 that has no status as a security event', async () => {
    const error = errorFromResponse(409, 'POST', [
      { code: 'NO_CURRENT_DATA_OWNER' }
    ])
    const request = fakeRequest(error, { method: 'post' })

    await respondToCatalogueApiError(request, fakeToolkit())

    expect(error.output.statusCode).toBe(statusCodes.notFound)
    expect(request.logger.warn).not.toHaveBeenCalled()
  })
})
