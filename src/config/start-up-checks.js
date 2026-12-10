// Checks run when the service starts, so a CDP environment can't be started
// with settings that hide security events from the logs. They name the
// variables only and never print their values.

import { sessionRenewIntervalMs } from './session-timings.js'

const localEnvironment = 'local'
const allowedLogLevels = new Set(['warn', 'info', 'debug', 'trace'])

const millisecondsInSecond = 1000
const millisecondsInHour = 60 * 60 * 1000
const MAX_ABSOLUTE_SESSION_HOURS = 21
const MAX_SIGN_IN_STATE_HOURS = 1

// The longest the time settings can be. WCAG 2.2.1 only allows a limit that
// can't be extended when it is over 20 hours, so a session never lasts longer
// than the 21 hours the plan decides, and the state kept before sign-in, which
// anyone can create without an account, never lasts longer than an hour.
export const maxSessionAbsoluteTtlMs =
  MAX_ABSOLUTE_SESSION_HOURS * millisecondsInHour
export const maxSignInStateTtlMs = MAX_SIGN_IN_STATE_HOURS * millisecondsInHour

/**
 * Lists the time settings that are longer than they may be, in any
 * environment. Names the variables only, never their values.
 * @param {import('convict').Config<*>} appConfig - the validated config
 * @returns {string[]} problems, empty when the times are allowed
 */
export function findTimeLimitProblems(appConfig) {
  const problems = []

  if (appConfig.get('session.absoluteTtl') > maxSessionAbsoluteTtlMs) {
    problems.push('SESSION_ABSOLUTE_TTL must be at most 21 hours')
  }

  if (appConfig.get('auth.stateTtl') > maxSignInStateTtlMs) {
    problems.push('SIGN_IN_STATE_TTL must be at most 1 hour')
  }

  // The warning opens before the idle limit, so it must be shorter than it, and
  // shorter by a session's renewal interval too, because the page counts the
  // idle time less that (ADR 0014)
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

// CDP environment names such as dev, test, perf-test and prod
const environmentNamePattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const backendServiceName = 'livestock-data-catalogue-backend'
// Where a developer's backend can be when ENVIRONMENT is local: this machine,
// or the Docker host from inside a container. compose.yml has no backend
// service of its own, so no Compose service name is listed
const localBackendHosts = new Set([
  'localhost',
  '127.0.0.1',
  '[::1]',
  'host.docker.internal'
])

/**
 * The backend's address inside CDP, the pattern CDP documents for one service
 * calling another.
 * @param {string} environment - a CDP environment, such as dev
 * @returns {string} for example https://livestock-data-catalogue-backend.dev.cdp-int.defra.cloud
 */
export function backendCdpAddress(environment) {
  return `https://${backendServiceName}.${environment}.cdp-int.defra.cloud`
}

function findLocalBackendProblems(address) {
  // No address is for production's own check to report
  if (!address || localBackendHosts.has(new URL(address).hostname)) {
    return []
  }

  return [
    'BACKEND_API_URL must be on this machine (localhost, 127.0.0.1, [::1] or host.docker.internal) when ENVIRONMENT is local'
  ]
}

/**
 * Lists what stops the backend's address being used. Whenever ENVIRONMENT
 * isn't exactly "local", only the backend's CDP address for that environment
 * is accepted, with no path, port, credentials, query or fragment. When it is
 * local, only this machine or the Docker host is accepted. Either way a
 * changed setting can't send users' access tokens to another host. Names the
 * variables only, never their values.
 * @param {import('convict').Config<*>} appConfig - the validated config
 * @returns {string[]} problems, empty when the address is allowed
 */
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

  // new URL() writes the address as the browser would, so letter case and a
  // trailing slash can't hide a different host
  const expectedHref = new URL(backendCdpAddress(environment)).href
  if (new URL(address).href !== expectedHref) {
    return [
      'BACKEND_API_URL must be the backend CDP address for this environment: https://livestock-data-catalogue-backend.<ENVIRONMENT>.cdp-int.defra.cloud'
    ]
  }

  return []
}

/**
 * Lists what stops the environment and log settings being used.
 *
 * Whenever ENVIRONMENT isn't exactly "local" (every CDP environment sets it),
 * the service must run in production mode, with ECS logs, logging turned on,
 * a level that keeps the security events (warnings and above) and the default
 * redaction of headers.
 * @param {import('convict').Config<*>} appConfig - the validated config
 * @param {NodeJS.ProcessEnv} env - the process environment
 * @returns {string[]} problems, empty when the settings are safe
 */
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
