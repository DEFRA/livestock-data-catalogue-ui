import { vi } from 'vitest'

import { signOutRedirectUrl } from './sign-out-redirect.js'

const discoveryUri =
  'https://login.microsoftonline.com/fake-tenant/v2.0/.well-known/openid-configuration'
const endSessionEndpoint =
  'https://login.microsoftonline.com/fake-tenant/oauth2/v2.0/logout'
const externalBaseUrl = 'http://localhost:3000'

describe('#signOutRedirectUrl', () => {
  let logger

  beforeEach(() => {
    logger = { warn: vi.fn() }
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  function stubDiscovery(response) {
    vi.spyOn(globalThis, 'fetch').mockImplementation(response)
  }

  function redirect(options = {}) {
    return signOutRedirectUrl({
      discoveryUri,
      externalBaseUrl,
      logger,
      ...options
    })
  }

  test('sends the user to the sign-out page Entra ID names, which returns them to the signed out page', async () => {
    stubDiscovery(() =>
      Promise.resolve(
        Response.json({ end_session_endpoint: endSessionEndpoint })
      )
    )

    const url = new URL(await redirect({ loginHint: 'fake-login-hint' }))

    expect(`${url.origin}${url.pathname}`).toBe(endSessionEndpoint)
    expect(url.searchParams.get('post_logout_redirect_uri')).toBe(
      'http://localhost:3000/auth/signed-out'
    )
    expect(url.searchParams.get('logout_hint')).toBe('fake-login-hint')
    expect(logger.warn).not.toHaveBeenCalled()
  })

  describe.each([
    [
      'Entra ID cannot be reached',
      () =>
        Promise.reject(
          Object.assign(new TypeError('fetch failed: fake-secret-detail'), {
            cause: { code: 'ECONNREFUSED' }
          })
        ),
      'ECONNREFUSED'
    ],
    [
      'Entra ID answers with an error status',
      () =>
        Promise.resolve(new Response('fake-secret-detail', { status: 503 })),
      'discovery_failed'
    ],
    [
      'Entra ID names no sign-out page',
      () => Promise.resolve(Response.json({ detail: 'fake-secret-detail' })),
      'no_sign_out_address'
    ],
    [
      'Entra ID names a sign-out page on another site',
      () =>
        Promise.resolve(
          Response.json({
            end_session_endpoint: 'https://evil.example/fake-secret-detail'
          })
        ),
      'no_sign_out_address'
    ]
  ])('When %s', (_scenario, response, expectedCode) => {
    test('sends the user straight to the signed out page', async () => {
      stubDiscovery(response)

      expect(await redirect()).toBe('/auth/signed-out')
    })

    test('logs a fixed reason and a code, and never the details', async () => {
      stubDiscovery(response)

      await redirect()

      expect(logger.warn).toHaveBeenCalledTimes(1)
      expect(logger.warn).toHaveBeenCalledWith(
        `Could not reach Entra ID to sign the user out there, so they were signed out of this service only (code: ${expectedCode})`
      )
      expect(logger.warn.mock.calls[0][0]).not.toContain('fake-secret-detail')
    })
  })
})
