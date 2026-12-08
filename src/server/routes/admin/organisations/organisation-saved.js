import { dropRecordNames } from '#/server/common/helpers/catalogue-api/record-names.js'
import { rememberMessage } from '../admin-message.js'
import { redirectTo } from '../admin-pages.js'
import { organisationsPath } from './organisation-paths.js'

/**
 * What every save of an organisation does at the end (UI-PAGES.md section
 * 6.2): forgets the cached names, so the change shows at once, tells the next
 * page what happened, and sends the user there (post, redirect, get).
 * @param {import('@hapi/hapi').Request} request
 * @param {import('@hapi/hapi').ResponseToolkit} h
 * @param {object} saved
 * @param {string} saved.message - for the success banner
 * @param {string} saved.address - the page to go to
 */
export function finishSave(request, h, { message, address }) {
  dropRecordNames(organisationsPath)
  rememberMessage(request, message)
  return redirectTo(h, address)
}
