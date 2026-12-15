const messageKey = 'adminMessage'

export function rememberMessage(request, message) {
  request.yar.set(messageKey, message)
}

export function takeMessage(request) {
  const message = request.yar.get(messageKey, true)
  return typeof message === 'string' ? message : null
}
