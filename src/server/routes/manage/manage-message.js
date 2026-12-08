/**
 * A message for the next manage page only (UI-PAGES.md section 1): "Data
 * asset created. Its identifier is DA11111" and the like. It is kept in the
 * user's server-side session, never in an address, so a reload, the back
 * button or a copied address can't show a message for something that didn't
 * happen.
 */

const messageKey = 'manageMessage'
const draftAgainKey = 'manageDraftAgain'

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

/**
 * Leaves the "draft again" notice for the page a save goes to, when the API
 * says the change sent a published data asset back to Draft
 * (`meta.returnedToDraft`, UI-PAGES.md section 5.3).
 * @param {import('@hapi/hapi').Request} request
 * @param {string} title - the data asset's title
 */
export function rememberDraftAgain(request, title) {
  request.yar.set(
    draftAgainKey,
    `${title} is a draft again. Catalogue users cannot see it until you publish it again.`
  )
}

/**
 * The "draft again" notice left for this page, which is then forgotten.
 * @param {import('@hapi/hapi').Request} request
 * @returns {string|null}
 */
export function takeDraftAgain(request) {
  const message = request.yar.get(draftAgainKey, true)
  return typeof message === 'string' ? message : null
}
