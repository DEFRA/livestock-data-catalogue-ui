/**
 * A message for the next page only (UI-PAGES.md section 1): "Organisation
 * added" and the like. It is kept in the user's server-side session, never in
 * an address, so a reload, the back button or a copied address can't show a
 * message for something that didn't happen.
 */

const messageKey = 'adminMessage'

/**
 * @param {import('@hapi/hapi').Request} request
 * @param {string} message - plain text, shown escaped
 */
export function rememberMessage(request, message) {
  request.yar.set(messageKey, message)
}

/**
 * The message left for this page, which is then forgotten.
 * @param {import('@hapi/hapi').Request} request
 * @returns {string|null}
 */
export function takeMessage(request) {
  const message = request.yar.get(messageKey, true)
  return typeof message === 'string' ? message : null
}
