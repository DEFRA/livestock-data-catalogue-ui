import { authPaths } from '#/server/common/constants/auth-paths.js'
import { errorCode } from './error-code.js'

const discoveryTimeoutMs = 5000

function discoveryError(code) {
  return Object.assign(new Error(code), { code })
}

async function fetchEndSessionEndpoint(discoveryUri) {
  const response = await fetch(discoveryUri, {
    signal: AbortSignal.timeout(discoveryTimeoutMs)
  })
  if (!response.ok) {
    throw discoveryError('discovery_failed')
  }

  const { end_session_endpoint: endSessionEndpoint } = await response.json()
  const endSessionUrl = URL.parse(endSessionEndpoint)

  if (endSessionUrl?.origin !== new URL(discoveryUri).origin) {
    throw discoveryError('no_sign_out_address')
  }
  return endSessionUrl
}

export async function signOutRedirectUrl({
  discoveryUri,
  externalBaseUrl,
  loginHint,
  logger
}) {
  try {
    const endSessionUrl = await fetchEndSessionEndpoint(discoveryUri)
    endSessionUrl.searchParams.set(
      'post_logout_redirect_uri',
      new URL(authPaths.signedOut, externalBaseUrl).href
    )
    if (loginHint) {
      endSessionUrl.searchParams.set('logout_hint', loginHint)
    }
    return endSessionUrl.href
  } catch (error) {
    logger.warn(
      `Could not reach Entra ID to sign the user out there, so they were signed out of this service only (code: ${errorCode(error)})`
    )
    return authPaths.signedOut
  }
}
