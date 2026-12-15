import { config } from '#/config/config.js'
import { sessionRenewIntervalMs } from '#/config/session-timings.js'
import { authPaths } from '#/server/common/constants/auth-paths.js'
import { absoluteTimeLeftMs } from '#/server/common/helpers/auth/session-limits.js'
import { formatDuration } from '#/server/common/helpers/format-duration.js'

const millisecondsInSecond = 1000

export function buildSessionTimeout(request) {
  if (!request?.auth?.isAuthenticated) {
    return undefined
  }

  const idleLimitMs =
    Math.min(
      config.get('session.cookie.ttl'),
      config.get('session.cache.ttl')
    ) - sessionRenewIntervalMs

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
