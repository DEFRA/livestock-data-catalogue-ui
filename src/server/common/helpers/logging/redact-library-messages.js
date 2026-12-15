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

  return message === error?.message ? withoutMessage : message
}

export function redactLibraryMessages(args, method) {
  const [first] = args
  const error = errorIn(first)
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
