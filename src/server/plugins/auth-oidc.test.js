import { MockProvider, WebIdentityTokenProvider } from '@defra/hapi-auth-oidc'

import { vi } from 'vitest'

import { authOidc, createTokenProvider } from './auth-oidc.js'

const placeholderId = '00000000-0000-0000-0000-000000000000'
const fakeUiClientId = '00000000-0000-0000-0000-00000000000b'
const fakeApiClientId = '00000000-0000-0000-0000-00000000000c'

describe('#authOidc', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.resetModules()
  })

  test('asks for the backend API scope first, so the access token is for the backend API', () => {
    expect(authOidc.options.oidc.scope).toBe(
      `api://${placeholderId}/access_as_user openid profile email offline_access user.read`
    )
  })

  test('asks for the API registration scope, not the UI registration, when the two have different client IDs', async () => {
    vi.stubEnv('ENTRA_CLIENT_ID', fakeUiClientId)
    vi.stubEnv('ENTRA_API_CLIENT_ID', fakeApiClientId)
    vi.resetModules()

    const { authOidc: configuredAuthOidc } = await import('./auth-oidc.js')

    expect(configuredAuthOidc.options.oidc.clientId).toBe(fakeUiClientId)
    expect(configuredAuthOidc.options.oidc.scope).toBe(
      `api://${fakeApiClientId}/access_as_user openid profile email offline_access user.read`
    )
    expect(configuredAuthOidc.options.oidc.scope).not.toContain(fakeUiClientId)
  })

  test('finds Microsoft Entra ID for the configured tenant', () => {
    expect(authOidc.options.oidc.discoveryUri).toBe(
      `https://login.microsoftonline.com/${placeholderId}/v2.0/.well-known/openid-configuration`
    )
  })

  test('returns the user to the sign-in callback route', () => {
    expect(authOidc.options.oidc).toMatchObject({
      loginCallbackUri: '/auth/callback',
      externalBaseUrl: 'http://localhost:3000',
      responseMode: 'query'
    })
  })

  test('protects the sign-in state cookie, and keeps it for 10 minutes', () => {
    expect(authOidc.options.cookieOptions).toMatchObject({
      isHttpOnly: true,
      isSecure: false,
      isSameSite: 'Lax',
      ttl: 10 * 60 * 1000
    })
  })

  test('uses a short-lived AWS STS web identity token with the configured audience', () => {
    const provider = createTokenProvider(
      'web-identity',
      'api://AzureADTokenExchange'
    )

    expect(provider).toBeInstanceOf(WebIdentityTokenProvider)
    expect(provider.audience).toEqual(['api://AzureADTokenExchange'])
  })

  test('uses the mock token provider when asked', () => {
    expect(createTokenProvider('mock', 'api://AzureADTokenExchange')).toEqual(
      expect.any(MockProvider)
    )
  })
})
