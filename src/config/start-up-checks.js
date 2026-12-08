// Checks run when the service starts, so a CDP environment can't be started
// with settings that hide security events from the logs. They name the
// variables only and never print their values.

const localEnvironment = 'local'
const allowedLogLevels = new Set(['warn', 'info', 'debug', 'trace'])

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

  return problems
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
