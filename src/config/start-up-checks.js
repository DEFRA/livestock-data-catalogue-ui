import { sessionRenewIntervalMs } from './session-timings.js'

const localEnvironment = 'local'
const allowedLogLevels = new Set(['warn', 'info', 'debug', 'trace'])

const millisecondsInSecond = 1000
const millisecondsInHour = 60 * 60 * 1000
const MAX_ABSOLUTE_SESSION_HOURS = 21
const MAX_SIGN_IN_STATE_HOURS = 1

export const maxSessionAbsoluteTtlMs =
  MAX_ABSOLUTE_SESSION_HOURS * millisecondsInHour
export const maxSignInStateTtlMs = MAX_SIGN_IN_STATE_HOURS * millisecondsInHour

export function findTimeLimitProblems(appConfig) {
  const problems = []

  if (appConfig.get('session.absoluteTtl') > maxSessionAbsoluteTtlMs) {
    problems.push('SESSION_ABSOLUTE_TTL must be at most 21 hours')
  }

  if (appConfig.get('auth.stateTtl') > maxSignInStateTtlMs) {
    problems.push('SIGN_IN_STATE_TTL must be at most 1 hour')
  }

  const idleLimitMs = Math.min(
    appConfig.get('session.cookie.ttl'),
    appConfig.get('session.cache.ttl')
  )
  const warningMs =
    appConfig.get('session.warningSeconds') * millisecondsInSecond
  if (warningMs + sessionRenewIntervalMs >= idleLimitMs) {
    problems.push(
      'SESSION_WARNING_SECONDS must be at least 1 minute shorter than SESSION_COOKIE_TTL and SESSION_CACHE_TTL'
    )
  }

  return problems
}

const environmentNamePattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const backendServiceName = 'livestock-data-catalogue-backend'
const localBackendHosts = new Set([
  'localhost',
  '127.0.0.1',
  '[::1]',
  'host.docker.internal'
])

export function backendCdpAddress(environment) {
  return `https://${backendServiceName}.${environment}.cdp-int.defra.cloud`
}

function findLocalBackendProblems(address) {
  if (!address || localBackendHosts.has(new URL(address).hostname)) {
    return []
  }

  return [
    'BACKEND_API_URL must be on this machine (localhost, 127.0.0.1, [::1] or host.docker.internal) when ENVIRONMENT is local'
  ]
}

export function findBackendApiProblems(appConfig) {
  const environment = appConfig.get('environment')
  if (!environment) {
    return []
  }

  if (environment === localEnvironment) {
    return findLocalBackendProblems(appConfig.get('backendApi.url'))
  }

  if (!environmentNamePattern.test(environment)) {
    return ['ENVIRONMENT must be lower case letters, numbers and hyphens']
  }

  const address = appConfig.get('backendApi.url')
  if (!address) {
    return ['BACKEND_API_URL is not set']
  }

  const expectedHref = new URL(backendCdpAddress(environment)).href
  if (new URL(address).href !== expectedHref) {
    return [
      'BACKEND_API_URL must be the backend CDP address for this environment: https://livestock-data-catalogue-backend.<ENVIRONMENT>.cdp-int.defra.cloud'
    ]
  }

  return []
}

export function findEnvironmentProblems(appConfig, env = process.env) {
  const environment = appConfig.get('environment')
  if (!environment) {
    return ['ENVIRONMENT is not set']
  }

  if (environment === localEnvironment) {
    return []
  }

  const problems = []

  if (!appConfig.get('isProduction')) {
    problems.push('NODE_ENV must be production')
  }

  if (!appConfig.get('log.enabled')) {
    problems.push('LOG_ENABLED must not be false')
  }

  if (!allowedLogLevels.has(appConfig.get('log.level'))) {
    problems.push('LOG_LEVEL must be warn, info, debug or trace')
  }

  if (appConfig.get('log.format') !== 'ecs') {
    problems.push('LOG_FORMAT must be ecs')
  }

  if (env.LOG_REDACT !== undefined) {
    problems.push('LOG_REDACT must not be set')
  }

  return problems
}
