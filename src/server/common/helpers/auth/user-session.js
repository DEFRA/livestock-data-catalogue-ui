import { absoluteTimeLeftMs, sessionCacheTtlMs } from './session-limits.js'
import { errorCode } from './error-code.js'
import { sessionRenewIntervalMs } from '#/config/session-timings.js'

/**
 * @typedef {object} UserSession
 * @property {string} id - the user's Entra ID object ID (oid)
 * @property {string} displayName
 * @property {string} email
 * @property {string} [loginHint] - used to skip the account picker on sign out
 * @property {string} accessToken - for the backend API; never sent to the browser
 * @property {string} refreshToken
 * @property {string|null} expiresAt - when the access token expires (ISO 8601)
 * @property {string} signedInAt - when the user signed in (ISO 8601), where the
 * absolute session limit counts from
 * @property {number} [renewedAt] - when the session was last saved with a new
 * idle time (milliseconds since 1970), so a request that comes soon after
 * doesn't save it again
 */

/**
 * What renewUserSession did.
 */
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

/**
 * Builds the server-side session from a completed Entra ID sign-in.
 * @returns {UserSession}
 */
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

/**
 * Sessions saved before roles were removed still hold them, so this drops them.
 */
function withoutRoles(userSession) {
  return Object.fromEntries(
    Object.entries(userSession).filter(([key]) => key !== 'roles')
  )
}

/**
 * Updates a session with refreshed tokens. Claims come back only when Entra
 * ID returns a new ID token, so the user's details are updated only then.
 * @returns {UserSession}
 */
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

/**
 * Deletes a session from the store. If the store can't be reached the user is
 * still signed out, because the cookie is cleared or no longer works; the
 * server copy then expires on its own, at the latest at its time-to-live.
 * @param {import('@hapi/hapi').Request} request
 * @param {string} sessionId
 */
export async function dropUserSession(request, sessionId) {
  try {
    await request.server.userSessionCache.drop(sessionId)
  } catch (error) {
    request.logger.error(
      `Could not delete an ended server session (code: ${errorCode(error)})`
    )
  }
}

/**
 * Checks the session behind a session cookie, refreshing the access token
 * when it is close to expiry. Fails closed: if the session is missing, has
 * reached its absolute limit or can't be refreshed, the session is dropped and
 * the user is treated as signed out.
 * @param {import('@hapi/hapi').Request} request
 * @param {{ sessionId?: string }} cookieSession
 */
export async function validateUserSession(request, cookieSession) {
  const sessionId = cookieSession?.sessionId
  if (!sessionId) {
    return { isValid: false }
  }

  const userSession = await readUserSession(request, sessionId)
  if (!userSession) {
    return { isValid: false }
  }

  // However active the user is, a session ends a fixed time after sign-in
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

    // New tokens must be kept, or the next request would use the old ones,
    // so this save happens here, and fails closed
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

/**
 * Whether the session was saved with a new idle time less than
 * sessionRenewIntervalMs ago. A session with no usable `renewedAt` (saved
 * before it existed) has not been, and neither has one dated in the future.
 * @param {unknown} renewedAt
 * @returns {boolean}
 */
function wasRenewedRecently(renewedAt) {
  if (typeof renewedAt !== 'number') {
    return false
  }

  const sinceMs = Date.now() - renewedAt
  return sinceMs >= 0 && sinceMs < sessionRenewIntervalMs
}

/**
 * Starts the idle time of the user's session again, from now, so the idle
 * limit counts from the user's last accepted request (as the cookie's does)
 * and the timeout warning, which tells the page when the session will end, is
 * true. It is saved for the idle limit, or the time left before the absolute
 * end if that is shorter.
 *
 * It runs after a request is accepted (plugins/session-renewal.js), not when the
 * session is checked, so a request that is refused, such as a form with no CSRF
 * token or with fields the page doesn't have, never keeps a session alive.
 *
 * It saves at most once for each sessionRenewIntervalMs, because each save is a
 * write to Redis, unless the caller needs it now (`force`, for "Stay signed
 * in"). The token refresh in validateUserSession saves the session too, with a
 * new `renewedAt`, so a request that refreshed the token isn't saved twice.
 *
 * The session is read again just before it is written, and only written if it
 * is still there, so a request that was still running when the user signed
 * out (in another tab, say) can't bring the session back. A request that
 * reads it just before another ends it can still write it back: the gap is the
 * time between this read and write, which is short (ADR 0014).
 *
 * It fails open: if the store can't be read or written the request is still
 * accepted and the user stays signed in (a warning is logged, with a code only),
 * because only the restart of the idle time failed. Saving a refreshed token,
 * in validateUserSession, is different: it fails closed.
 * @param {import('@hapi/hapi').Request} request
 * @param {{ force?: boolean }} [options]
 * @returns {Promise<string>} one of `renewal`
 */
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
    // The user is still signed in, because this request was accepted and the
    // session is as valid as it was. Only the idle time was not restarted, so
    // the session may end sooner than the page said. Nothing of the session
    // goes in the log.
    request.logger.warn(
      `The session could not be renewed, so its idle time was not restarted (code: ${errorCode(error)})`
    )
    return renewal.failed
  }
}
