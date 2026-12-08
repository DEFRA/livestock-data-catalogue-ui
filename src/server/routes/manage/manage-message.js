/**
 * A message for the next manage page only (UI-PAGES.md section 1): "Data
 * asset created. Its identifier is DA11111" and the like. It is kept in the
 * user's server-side session, never in an address, so a reload, the back
 * button or a copied address can't show a message for something that didn't
 * happen.
 */

const messageKey = 'manageMessage'

/**
 * @param {import('@hapi/hapi').Request} request
 * @param {string} message - plain text, shown escaped
 */
export function rememberManageMessage(request, message) {
  request.yar.set(messageKey, message)
}

/**
 * The message left for this page, which is then forgotten.
 * @param {import('@hapi/hapi').Request} request
 * @returns {string|null}
 */
export function takeManageMessage(request) {
  const message = request.yar.get(messageKey, true)
  return typeof message === 'string' ? message : null
}
