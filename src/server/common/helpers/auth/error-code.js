const codePattern = /^[A-Za-z0-9_.-]{1,64}$/
const unknownCode = 'unknown'

export function errorCode(error) {
  const candidates = [
    error?.error,
    error?.code,
    error?.cause?.code,
    error?.name
  ]
  const code = candidates.find(
    (candidate) => typeof candidate === 'string' && codePattern.test(candidate)
  )

  return code ?? unknownCode
}
