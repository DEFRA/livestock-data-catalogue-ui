import { statusCodes } from '#/server/common/constants/status-codes.js'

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

        if (statusCode === statusCodes.notFound) {
          return h
            .view('error/not-found', { pageTitle: 'Page not found' })
            .code(statusCode)
        }

        if (statusCode >= statusCodes.internalServerError) {
          request.logger.error(response.stack)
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
