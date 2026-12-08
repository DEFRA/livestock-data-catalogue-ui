const entraLoginOrigin = 'https://login.microsoftonline.com'

export function entraDiscoveryUri(tenantId) {
  return `${entraLoginOrigin}/${encodeURIComponent(tenantId)}/v2.0/.well-known/openid-configuration`
}

/**
 * The backend API scope comes first because Entra ID issues the access token
 * for the first resource requested, and the backend validates that token. It is
 * built from the client ID of the backend API's own App Registration, not this
 * service's. The other scopes give the user's identity and a refresh token.
 * @param {string} apiClientId - the backend API registration's client ID
 * @param {string} apiScope - the name of the scope the API registration exposes
 */
export function entraScope(apiClientId, apiScope) {
  return [
    `api://${apiClientId}/${apiScope}`,
    'openid',
    'profile',
    'email',
    'offline_access',
    'user.read'
  ].join(' ')
}
