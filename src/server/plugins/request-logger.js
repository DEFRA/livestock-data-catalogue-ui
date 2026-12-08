import hapiPino from 'hapi-pino'

import { loggerOptions } from './logger-options.js'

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
    serializers: { req: withoutQuery },
    ...loggerOptions
  }
}

export { requestLogger }
