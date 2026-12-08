/**
 * Removes personal data and error text from the messages @defra/hapi-auth-oidc
 * logs, through the `request.logger` it shares with this service. A pino
 * `hooks.logMethod` sees every message before it is written.
 *
 * The messages are written by the library, so this changes only the exact
 * ones below, and leaves every other message alone. A test reads the
 * installed library and fails if its wording changes, so a new version's
 * messages are looked at before they reach the logs.
 *
 * - refresh.js: `Token for user ${name} expiring, attempting to refresh` has
 *   the user's name
 * - hapi-auth-oidc.js: `Post login failed: ${details}` and `PreLogin Federated
 *   login failed: ${details}` have Entra ID's error and its description
 * - web-identity.js: `[Web Identity] refresh failed. Error: ${message}` and
 *   `[Web Identity] token validation error: ${message}` have error messages
 * - refresh.js logs `logger.warn(e, e.message)`: the message is the error's
 */

const withoutMessage = 'An error was logged without its message'

function isAfterPrefix(message, prefix) {
  return message === prefix || message.startsWith(`${prefix}:`)
}

const messageRules = [
  {
    matches: (message) =>
      message.startsWith('Token for user ') &&
      message.endsWith(' expiring, attempting to refresh'),
    replacement: 'Token expiring, attempting to refresh'
  },
  {
    matches: (message) => isAfterPrefix(message, 'Post login failed'),
    replacement: 'Post login failed: the sign-in response was not accepted'
  },
  {
    matches: (message) =>
      isAfterPrefix(message, 'PreLogin Federated login failed'),
    replacement:
      'PreLogin Federated login failed: the sign-in request could not be started'
  },
  {
    matches: (message) =>
      message.startsWith('[Web Identity] refresh failed. Error:'),
    replacement: '[Web Identity] refresh failed'
  },
  {
    matches: (message) =>
      message.startsWith('[Web Identity] token validation error:'),
    replacement: '[Web Identity] token validation error'
  }
]

function errorIn(firstArgument) {
  if (firstArgument instanceof Error) {
    return firstArgument
  }
  return firstArgument?.err instanceof Error ? firstArgument.err : undefined
}

function safeMessage(message, error) {
  if (typeof message !== 'string') {
    return message
  }

  const rule = messageRules.find(({ matches }) => matches(message))
  if (rule) {
    return rule.replacement
  }

  return error && message === error.message ? withoutMessage : message
}

/**
 * A pino `hooks.logMethod`: passes the log call on with a safe message.
 * @param {unknown[]} args - what was passed to logger.info, logger.warn and so on
 * @param {Function} method - pino's own method
 * @this {import('pino').Logger}
 */
export function redactLibraryMessages(args, method) {
  const [first] = args
  const error = errorIn(first)
  // With an object first, the message is the second argument. An error alone
  // has no message, and pino would use the error's own.
  const messageIndex = typeof first === 'string' ? 0 : 1
  const message = args[messageIndex]
  const safe =
    message === undefined && first instanceof Error
      ? withoutMessage
      : safeMessage(message, error)

  if (safe === message) {
    return method.apply(this, args)
  }

  const safeArgs = [...args]
  safeArgs[messageIndex] = safe
  return method.apply(this, safeArgs)
}
