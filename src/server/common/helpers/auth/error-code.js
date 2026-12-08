const codePattern = /^[A-Za-z0-9_.-]{1,64}$/
const unknownCode = 'unknown'

/**
 * A short code for what went wrong, safe to log. Sign-in and session failures
 * must never log `error.message`, because Entra ID's errors can hold details
 * such as trace IDs, tenant IDs and parts of tokens. This returns only a code
 * made of letters, numbers and `_ . -`, such as Entra ID's `invalid_grant`,
 * a library's code or the kind of error. Anything else is `unknown`.
 * @param {unknown} error
 * @returns {string}
 */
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
