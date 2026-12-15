import {
  hapiAuthOidcPlugin,
  MockProvider,
  WebIdentityTokenProvider
} from '@defra/hapi-auth-oidc'

import { config } from '#/config/config.js'
import { authPaths } from '#/server/common/constants/auth-paths.js'
import {
  entraDiscoveryUri,
  entraScope
} from '#/server/common/helpers/auth/entra.js'

const authConfig = config.get('auth')

export function createTokenProvider(providerType, audience) {
  if (providerType === 'mock') {
    return new MockProvider({})
  }
  return new WebIdentityTokenProvider({ audience: [audience] })
}

export const authOidc = {
  plugin: hapiAuthOidcPlugin,
  options: {
    oidc: {
      clientId: authConfig.clientId,
      discoveryUri: entraDiscoveryUri(authConfig.tenantId),
      externalBaseUrl: authConfig.externalBaseUrl,
      loginCallbackUri: authPaths.callback,
      responseMode: authConfig.responseMode,
      scope: entraScope(authConfig.apiClientId, authConfig.apiScope),
      authProvider: createTokenProvider(
        authConfig.tokenProvider,
        authConfig.federatedCredentialAudience
      )
    },
    cookieOptions: {
      password: config.get('session.cookie.password'),
      isHttpOnly: true,
      isSecure: authConfig.stateCookie.isSecure,
      isSameSite: authConfig.stateCookie.isSameSite,
      ttl: authConfig.stateTtl
    }
  }
}
