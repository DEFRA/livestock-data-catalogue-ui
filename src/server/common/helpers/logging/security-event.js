/**
 * Logs a security event: a refused or suspicious request that the security
 * team may want to see. It is a warning with ECS event fields, so it can be
 * found in the logs, and it holds only a fixed message, never a name, a token
 * or what the user sent.
 * @param {import('@hapi/hapi').Request} request
 * @param {string} action - a short, fixed name, such as catalogue-api-forbidden
 * @param {string} message - a fixed sentence
 */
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
