import { statusCodes } from '#/server/common/constants/status-codes.js'
import { errorCode } from '#/server/common/helpers/auth/error-code.js'
import { timedOutPage } from '#/server/common/helpers/auth/timed-out-page.js'

/**
 * A form posted with no valid session, because it ended while the user filled
 * the form in. Only a route that needs sign in gets here (its authentication
 * mode is "required"), so a refused sign-in response from Microsoft, whose
 * route needs none, is not mistaken for it.
 * @param {import('@hapi/hapi').Request} request
 * @param {number} statusCode
 */
function endedSessionPost(request, statusCode) {
  return (
    statusCode === statusCodes.unauthorized &&
    request.method === 'post' &&
    request.auth.mode === 'required'
  )
}

/**
 * Shows the GOV.UK error pages instead of the framework's own errors:
 * "Page not found" for an address that does not exist, and "Sorry, there is a
 * problem with the service" for everything else. The pages say what to do, not
 * what went wrong: no stack trace, error message, error code or status number.
 * The details go to the log instead, with no personal data.
 *
 * Register it before the cache-control plugin: extensions run in the order they
 * were added, and cache-control must see the page made here.
 * @satisfies {import('@hapi/hapi').Plugin}
 */
export const errorPages = {
  plugin: {
    name: 'error-pages',
    register(server) {
      server.ext('onPreResponse', (request, h) => {
        const { response } = request

        if (!('isBoom' in response)) {
          return h.continue
        }

        const statusCode = response.output.statusCode

        if (endedSessionPost(request, statusCode)) {
          request.logger.warn(
            'A form was posted with no valid session, so the answer was not saved'
          )

          // "Sign in" returns to a GET of this same path: every POST route has
          // a GET route at its path (plugins/post-routes.test.js checks)
          return timedOutPage(h, { returnPath: request.path }).code(statusCode)
        }

        if (statusCode === statusCodes.notFound) {
          return h
            .view('error/not-found', { pageTitle: 'Page not found' })
            .code(statusCode)
        }

        if (statusCode >= statusCodes.internalServerError) {
          // A fixed line with the status and a safe code. The error goes in
          // `err`, which the logger writes as its type, code and stack frames,
          // never its message, which can hold tokens and names
          request.logger.error(
            { err: response },
            `The service failed with status ${statusCode} (code: ${errorCode(response)})`
          )
        } else {
          // Only the status, because the message can hold what the user sent
          request.logger.warn(
            `The request was refused with status ${statusCode}`
          )
        }

        return h
          .view('error/problem', {
            pageTitle: 'Sorry, there is a problem with the service'
          })
          .code(statusCode)
      })
    }
  }
}
