import { absoluteTimeLeftMs, sessionCacheTtlMs } from './session-limits.js'
import { errorCode } from './error-code.js'
import { sessionRenewIntervalMs } from '#/config/session-timings.js'

export const renewal = Object.freeze({
  renewed: 'renewed',
  recent: 'recent',
  gone: 'gone',
  failed: 'failed',
  skipped: 'skipped'
})

function userFromClaims(claims) {
  return {
    id: claims.oid,
    displayName: claims.name,
    email: claims.preferred_username,
    loginHint: claims.login_hint
  }
}

function expiresAtFrom(expiresInSeconds) {
  if (!Number.isFinite(expiresInSeconds)) {
    return null
  }
  return new Date(Date.now() + expiresInSeconds * 1000).toISOString()
}

export function createUserSession({
  accessToken,
  refreshToken,
  expiresIn,
  claims
}) {
  return {
    ...userFromClaims(claims),
    accessToken,
    refreshToken,
    expiresAt: expiresAtFrom(expiresIn),
    signedInAt: new Date().toISOString(),
    renewedAt: Date.now()
  }
}

function withoutRoles(userSession) {
  return Object.fromEntries(
    Object.entries(userSession).filter(([key]) => key !== 'roles')
  )
}

function refreshUserSession(userSession, token) {
  return {
    ...withoutRoles(userSession),
    ...(token.claims ? userFromClaims(token.claims) : {}),
    accessToken: token.accessToken,
    refreshToken: token.refreshToken ?? userSession.refreshToken,
    expiresAt: expiresAtFrom(token.expiresIn),
    renewedAt: Date.now()
  }
}

async function readUserSession(request, sessionId) {
  try {
    return await request.server.userSessionCache.get(sessionId)
  } catch (error) {
    request.logger.error(
      `Could not read the session store, so the user is treated as signed out (code: ${errorCode(error)})`
    )
    return null
  }
}

export async function dropUserSession(request, sessionId) {
  try {
    await request.server.userSessionCache.drop(sessionId)
  } catch (error) {
    request.logger.error(
      `Could not delete an ended server session (code: ${errorCode(error)})`
    )
  }
}

export async function validateUserSession(request, cookieSession) {
  const sessionId = cookieSession?.sessionId
  if (!sessionId) {
    return { isValid: false }
  }

  const userSession = await readUserSession(request, sessionId)
  if (!userSession) {
    return { isValid: false }
  }

  const absoluteTimeLeft = absoluteTimeLeftMs(userSession.signedInAt)
  if (absoluteTimeLeft <= 0) {
    request.logger.warn(
      'The session reached its absolute limit, so the user has been signed out'
    )
    await dropUserSession(request, sessionId)
    return { isValid: false }
  }

  try {
    const { token, refreshed } = await request.ensureValidToken(userSession)
    if (!refreshed) {
      return { isValid: true, credentials: userSession }
    }

    const refreshedSession = refreshUserSession(userSession, token)
    await request.server.userSessionCache.set(
      sessionId,
      refreshedSession,
      sessionCacheTtlMs(absoluteTimeLeft)
    )
    return { isValid: true, credentials: refreshedSession }
  } catch (error) {
    request.logger.warn(
      `Access token refresh failed, so the user has been signed out (code: ${errorCode(error)})`
    )
    await dropUserSession(request, sessionId)
    return { isValid: false }
  }
}

function wasRenewedRecently(renewedAt) {
  if (typeof renewedAt !== 'number') {
    return false
  }

  const sinceMs = Date.now() - renewedAt
  return sinceMs >= 0 && sinceMs < sessionRenewIntervalMs
}

export async function renewUserSession(request, { force = false } = {}) {
  const sessionId = request.auth.artifacts?.sessionId
  const userSession = request.auth.credentials
  if (!sessionId || !userSession) {
    return renewal.skipped
  }

  if (!force && wasRenewedRecently(userSession.renewedAt)) {
    return renewal.recent
  }

  const { userSessionCache } = request.server
  try {
    const current = await userSessionCache.get(sessionId)
    const absoluteTimeLeft = current
      ? absoluteTimeLeftMs(current.signedInAt)
      : 0
    if (absoluteTimeLeft <= 0) {
      return renewal.gone
    }

    await userSessionCache.set(
      sessionId,
      { ...current, renewedAt: Date.now() },
      sessionCacheTtlMs(absoluteTimeLeft)
    )
    return renewal.renewed
  } catch (error) {
    request.logger.warn(
      `The session could not be renewed, so its idle time was not restarted (code: ${errorCode(error)})`
    )
    return renewal.failed
  }
}
