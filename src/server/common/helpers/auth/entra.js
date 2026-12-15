const entraLoginOrigin = 'https://login.microsoftonline.com'

export function entraDiscoveryUri(tenantId) {
  return `${entraLoginOrigin}/${encodeURIComponent(tenantId)}/v2.0/.well-known/openid-configuration`
}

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
