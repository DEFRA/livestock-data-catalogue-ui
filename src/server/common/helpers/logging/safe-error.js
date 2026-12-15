import { errorCode } from '#/server/common/helpers/auth/error-code.js'

const frameLine = /^\s+at /
const typePattern = /^[A-Za-z0-9_$.-]{1,64}$/
const unknownType = 'unknown'
const defaultType = 'Error'

function typeOf(error) {
  const type = error.constructor?.name
  return typeof type === 'string' && typePattern.test(type) ? type : defaultType
}

function framesOf(error) {
  if (typeof error.stack !== 'string') {
    return ''
  }

  return error.stack
    .split('\n')
    .filter((line) => frameLine.test(line))
    .join('\n')
}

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

export function safeErrorLike(error) {
  const { type, code, stack = '' } = safeError(error)
  const errorLike = Object.create(Error.prototype)

  return Object.assign(errorLike, { name: type, message: code, stack })
}
