import { config } from '#/config/config.js'
import { authPaths } from '#/server/common/constants/auth-paths.js'
import { safeReturnPath } from '#/server/common/helpers/auth/return-path.js'
import { formatDuration } from '#/server/common/helpers/format-duration.js'

/**
 * The page shown when a session has ended without the user signing out
 * (UI-PAGES.md section 7.1): they were idle for too long, or reached the
 * absolute limit.
 *
 * For a form that was posted, `returnPath` is the POST's path, and "Sign in"
 * returns the user to a GET of that same path, which is the form's own page.
 * That works because every route that takes a POST from a form has a GET at the
 * same path, which plugins/post-routes.test.js checks. The path has no query
 * and none of the answer, so a search's words are not carried to sign in.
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
