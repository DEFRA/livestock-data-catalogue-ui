export function logSecurityEvent(request, action, message) {
  request.logger.warn(
    {
      event: {
        kind: 'event',
        category: ['iam'],
        type: ['denied'],
        action,
        outcome: 'failure'
      }
    },
    message
  )
}
