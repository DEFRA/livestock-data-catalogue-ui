import hapiPino from 'hapi-pino'

import { errorCode } from '#/server/common/helpers/auth/error-code.js'
import { loggerOptions } from './logger-options.js'

const describeCode = (error) => `code: ${errorCode(error)}`

const pathToIgnore = (_, request) =>
  request.path.startsWith('/public') ||
  request.path === '/health' ||
  request.path === '/favicon.ico'

/**
 * The request as logged: its path, never its query string. Data asset search
 * keeps its words in the address, so the query string can hold what people
 * search for. hapi-pino gives this the request as the standard serialiser has
 * already written it, with the path in `url` and the query as `query`.
 * @param {object} serialisedRequest
 */
function withoutQuery({ query: _query, ...serialisedRequest }) {
  return serialisedRequest
}

const requestLogger = {
  plugin: hapiPino,
  options: {
    ignoreFunc: pathToIgnore,
    ...loggerOptions,
    serializers: { ...loggerOptions.serializers, req: withoutQuery },
    // hapi-pino's default message for a request that failed is the error's
    // own message, which can hold tokens, names and Entra ID details
    customRequestErrorMessage: (_request, error) =>
      `The request failed (${describeCode(error)})`
  }
}

export { requestLogger }
