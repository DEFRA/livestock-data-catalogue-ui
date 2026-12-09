import { config } from '#/config/config.js'
import { authPaths } from '#/server/common/constants/auth-paths.js'
import { formatDuration } from '#/server/common/helpers/format-duration.js'

const millisecondsInSecond = 1000

/**
 * What the timeout warning (WCAG 2.2.1) needs to know, for a page for someone
 * who is signed in. Every page loaded by a signed-in user is a request that
 * starts the idle time again, so the session ends the idle limit after the
 * page loads, unless the user does something. The limit is the shorter of the
 * cookie's and the session store's. A page for someone who isn't signed in has
 * no warning, because they have no session to end.
 *
 * Nothing here is secret: it is the service's own settings and addresses.
 * @param {import('@hapi/hapi').Request} [request]
 * @returns {{
 *   idleSeconds: number,
 *   warningSeconds: number,
 *   warningText: string,
 *   staySignedInPath: string,
 *   signOutPath: string,
 *   timedOutPath: string
 * } | undefined} undefined when the user isn't signed in
 */
export function buildSessionTimeout(request) {
  if (!request?.auth?.isAuthenticated) {
    return undefined
  }

  const idleLimitMs = Math.min(
    config.get('session.cookie.ttl'),
    config.get('session.cache.ttl')
  )
  const warningSeconds = config.get('session.warningSeconds')

  return {
    idleSeconds: Math.floor(idleLimitMs / millisecondsInSecond),
    warningSeconds,
    warningText: formatDuration(warningSeconds * millisecondsInSecond),
    staySignedInPath: authPaths.staySignedIn,
    signOutPath: authPaths.signOut,
    timedOutPath: authPaths.timedOut
  }
}
