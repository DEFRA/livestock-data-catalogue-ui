import { config } from '#/config/config.js'
import { sessionRenewIntervalMs } from '#/config/session-timings.js'
import { authPaths } from '#/server/common/constants/auth-paths.js'
import { absoluteTimeLeftMs } from '#/server/common/helpers/auth/session-limits.js'
import { formatDuration } from '#/server/common/helpers/format-duration.js'

const millisecondsInSecond = 1000

/**
 * What the timeout warning (WCAG 2.2.1) needs to know, for a page for someone
 * who is signed in. Every page loaded by a signed-in user is a request that
 * starts the idle time again, so the session ends the idle limit after the
 * page loads, unless the user does something. The limit is the shorter of the
 * cookie's and the session store's, less the time a session can go unsaved
 * (sessionRenewIntervalMs), so the warning is never later than the end.
 *
 * Nothing is given when the absolute limit (UD12) comes first, because then the
 * session ends at the absolute limit whatever the user does, and "Stay signed
 * in" couldn't extend it: a warning would promise what the service can't do.
 * There is no warning before the absolute end, which UD12 accepts. A page for
 * someone who isn't signed in has no warning, because they have no session to
 * end.
 *
 * Nothing here is secret: it is the service's own settings and addresses.
 * @param {import('@hapi/hapi').Request} [request]
 * @returns {{
 *   idleSeconds: number,
 *   warningSeconds: number,
 *   warningText: string,
 *   staySignedInPath: string,
 *   signOutPath: string,
 *   timedOutPath: string,
 *   signedOutPath: string
 * } | undefined} undefined when the user isn't signed in, or the absolute
 * limit comes first
 */
export function buildSessionTimeout(request) {
  if (!request?.auth?.isAuthenticated) {
    return undefined
  }

  const idleLimitMs =
    Math.min(
      config.get('session.cookie.ttl'),
      config.get('session.cache.ttl')
    ) - sessionRenewIntervalMs

  // A user whose session came from a test has no sign-in time, so has no
  // absolute end to compare with
  const signedInAt = request.auth.credentials?.signedInAt
  const timeLeftMs =
    typeof signedInAt === 'string'
      ? absoluteTimeLeftMs(signedInAt)
      : Number.POSITIVE_INFINITY
  if (timeLeftMs <= idleLimitMs) {
    return undefined
  }

  const warningSeconds = config.get('session.warningSeconds')

  return {
    idleSeconds: Math.floor(idleLimitMs / millisecondsInSecond),
    warningSeconds,
    warningText: formatDuration(warningSeconds * millisecondsInSecond),
    staySignedInPath: authPaths.staySignedIn,
    signOutPath: authPaths.signOut,
    timedOutPath: authPaths.timedOut,
    signedOutPath: authPaths.signedOut
  }
}
