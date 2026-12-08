import { ecsFormat } from '@elastic/ecs-pino-format'
import { getTraceId } from '@defra/hapi-tracing'

import { config } from '#/config/config.js'
import { redactLibraryMessages } from '#/server/common/helpers/logging/redact-library-messages.js'
import {
  safeError,
  safeErrorLike
} from '#/server/common/helpers/logging/safe-error.js'

const logConfig = config.get('log')
const serviceName = config.get('serviceName')
const serviceVersion = config.get('serviceVersion')

const ecs = ecsFormat({
  serviceVersion,
  serviceName
})

// The ECS formatter reads an error's message and stack itself, before pino's
// serializers run, so it is given the error without its message
function ecsLog(logObject) {
  const { err } = logObject
  return ecs.formatters.log(
    err instanceof Error ? { ...logObject, err: safeErrorLike(err) } : logObject
  )
}

const formatters = {
  ecs: {
    ...ecs,
    formatters: { ...ecs.formatters, log: ecsLog }
  },
  'pino-pretty': { transport: { target: 'pino-pretty' } }
}

export const loggerOptions = {
  enabled: logConfig.enabled,
  ignorePaths: ['/health'],
  redact: {
    paths: logConfig.redact,
    remove: true
  },
  level: logConfig.level,
  // Errors are logged without their messages, and library messages without
  // names or error text: both can hold tokens, names and Entra ID details
  serializers: { err: safeError },
  hooks: { logMethod: redactLibraryMessages },
  ...formatters[logConfig.format],
  nesting: true,
  mixin() {
    const mixinValues = {}
    const traceId = getTraceId()
    if (traceId) {
      mixinValues.trace = { id: traceId }
    }
    return mixinValues
  }
}
