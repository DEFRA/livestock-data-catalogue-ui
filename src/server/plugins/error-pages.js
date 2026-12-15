import { statusCodes } from '#/server/common/constants/status-codes.js'
import { errorCode } from '#/server/common/helpers/auth/error-code.js'
import { timedOutPage } from '#/server/common/helpers/auth/timed-out-page.js'

function endedSessionPost(request, statusCode) {
  return (
    statusCode === statusCodes.unauthorized &&
    request.method === 'post' &&
    request.auth.mode === 'required'
  )
}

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

          return timedOutPage(h, { returnPath: request.path }).code(statusCode)
        }

        if (statusCode === statusCodes.notFound) {
          return h
            .view('error/not-found', { pageTitle: 'Page not found' })
            .code(statusCode)
        }

        if (statusCode >= statusCodes.internalServerError) {
          request.logger.error(
            { err: response },
            `The service failed with status ${statusCode} (code: ${errorCode(response)})`
          )
        } else {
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
