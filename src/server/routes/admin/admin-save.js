import { redirectTo } from '#/server/common/helpers/forms/list-pages.js'
import { logRecordSaved } from '#/server/common/helpers/logging/record-saved-event.js'
import { rememberMessage } from './admin-message.js'

/**
 * What every administration save does at the end (UI-PAGES.md section 6).
 */

/**
 * Forgets the cached names or list that the change makes out of date, so it
 * shows at once, tells the next page what happened, and sends the user there
 * (post, redirect, get).
 * @param {import('@hapi/hapi').Request} request
 * @param {import('@hapi/hapi').ResponseToolkit} h
 * @param {object} saved
 * @param {string} saved.message - for the success banner
 * @param {string} saved.address - the page to go to
 * @param {() => void} saved.dropCache - drops what the change makes out of date
 * @param {{ action: string, record: Record<string, string> }} [saved.logged] -
 * what to log about the save: a fixed action and identifiers only, never what
 * was typed (see logRecordSaved)
 */
export function finishSave(
  request,
  h,
  { message, address, dropCache, logged }
) {
  dropCache()
  if (logged) {
    logRecordSaved(request, logged)
  }
  rememberMessage(request, message)
  return redirectTo(h, address)
}
