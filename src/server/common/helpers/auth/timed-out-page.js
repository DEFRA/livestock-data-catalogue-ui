import { config } from '#/config/config.js'
import { authPaths } from '#/server/common/constants/auth-paths.js'
import { safeReturnPath } from '#/server/common/helpers/auth/return-path.js'
import { formatDuration } from '#/server/common/helpers/format-duration.js'

/**
 * The page shown when a session has ended without the user signing out
 * (UI-PAGES.md section 7.1): they were idle for too long, or reached the
 * absolute limit.
 * @param {import('@hapi/hapi').ResponseToolkit} h
 * @param {{ returnPath?: string }} [options] - `returnPath` is given when the
 * user had posted a form, so the page says the answer was not saved and "Sign
 * in" returns them to the form's address
 */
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
