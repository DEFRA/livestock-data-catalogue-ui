import hapiPino from 'hapi-pino'

import { errorCode } from '#/server/common/helpers/auth/error-code.js'
import { loggerOptions } from './logger-options.js'

const describeCode = (error) => `code: ${errorCode(error)}`

const pathToIgnore = (_, request) =>
  request.path.startsWith('/public') ||
  request.path === '/health' ||
  request.path === '/favicon.ico'

function withoutQuery({ query: _query, ...serialisedRequest }) {
  return serialisedRequest
}

const requestLogger = {
  plugin: hapiPino,
  options: {
    ignoreFunc: pathToIgnore,
    ...loggerOptions,
    serializers: { ...loggerOptions.serializers, req: withoutQuery },
    customRequestErrorMessage: (_request, error) =>
      `The request failed (${describeCode(error)})`
  }
}

export { requestLogger }
