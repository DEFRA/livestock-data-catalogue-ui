import { errorCode } from '#/server/common/helpers/auth/error-code.js'

const frameLine = /^\s+at /
const typePattern = /^[A-Za-z0-9_$.-]{1,64}$/
const unknownType = 'unknown'
const defaultType = 'Error'

function typeOf(error) {
  const type = error.constructor?.name
  return typeof type === 'string' && typePattern.test(type) ? type : defaultType
}

// Only the lines that are stack frames. The first line holds the error's
// message, which can run over several lines, so lines that don't look like
// frames are left out too.
function framesOf(error) {
  if (typeof error.stack !== 'string') {
    return ''
  }

  return error.stack
    .split('\n')
    .filter((line) => frameLine.test(line))
    .join('\n')
}

/**
 * An error as it may be logged: its type, a safe code (see errorCode) and its
 * stack frames, never its message. Error messages from Entra ID, the token
 * libraries and the platform can hold tokens, names, tenant IDs and trace IDs.
 * @param {unknown} error
 * @returns {{ type: string, code: string, stack?: string }}
 */
export function safeError(error) {
  if (!(error instanceof Error)) {
    return { type: unknownType, code: unknownType }
  }

  const stack = framesOf(error)
  return {
    type: typeOf(error),
    code: errorCode(error),
    ...(stack ? { stack } : {})
  }
}

/**
 * The same, as an object that is an Error, for log formats whose formatter
 * only reads an Error (ECS reads its message, type and stack). Its message is
 * the safe code.
 * @param {Error} error
 * @returns {Error}
 */
export function safeErrorLike(error) {
  const { type, code, stack = '' } = safeError(error)
  const errorLike = Object.create(Error.prototype)

  return Object.assign(errorLike, { name: type, message: code, stack })
}
