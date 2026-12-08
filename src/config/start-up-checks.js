// Checks run when the service starts, so a CDP environment can't be started
// with settings that hide security events from the logs. They name the
// variables only and never print their values.

const localEnvironment = 'local'
const allowedLogLevels = ['warn', 'info', 'debug', 'trace']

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

  if (!allowedLogLevels.includes(appConfig.get('log.level'))) {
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
