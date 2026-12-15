import { config } from '#/config/config.js'
import { authPaths } from '#/server/common/constants/auth-paths.js'
import { safeReturnPath } from '#/server/common/helpers/auth/return-path.js'
import { formatDuration } from '#/server/common/helpers/format-duration.js'

export function timedOutPage(h, { returnPath } = {}) {
  const answerNotSaved = returnPath !== undefined

  return h.view('auth/timed-out', {
    pageTitle: 'For your security, we signed you out',
    answerNotSaved,
    signInPath: answerNotSaved
      ? `${authPaths.signIn}?next=${encodeURIComponent(safeReturnPath(returnPath))}`
      : authPaths.signIn,
    idleTime: formatDuration(config.get('session.cookie.ttl')),
    absoluteTime: formatDuration(config.get('session.absoluteTtl'))
  })
}
