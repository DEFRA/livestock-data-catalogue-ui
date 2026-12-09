import { formatLondonDateTime } from '#/server/common/helpers/format-date-time.js'
import {
  listPageTitle,
  listPagination
} from '#/server/common/helpers/forms/list-pages.js'
import { manageDataAssetAddress } from '../manage-paths.js'
import { changeLines, madeBy } from './change-words.js'

/**
 * What the change history page shows (UI-PAGES.md section 5.17): each entry of
 * one page of the history, newest first, as the API sends it, with the time in
 * London, what changed and who made it.
 */

const notAvailable = 'Time not available'
export const historyPath = 'history'

/**
 * @param {string} identifier - a data asset's identifier
 * @returns {string} the history's address, such as /manage/data-assets/DA11111/history
 */
export function historyAddress(identifier) {
  return manageDataAssetAddress(identifier, historyPath)
}

/**
 * @param {object} options
 * @param {string} options.identifier
 * @param {string} options.title - the data asset's
 * @param {{ data: object[], meta: { page: { totalPages: number } } }} options.body
 * - one page of the history, from `GET …/changes`
 * @param {number} options.page - from 1
 */
export function buildHistoryView({ identifier, title, body, page }) {
  const { totalPages } = body.meta.page

  return {
    pageTitle: listPageTitle(`Change history: ${title}`, page, totalPages),
    title,
    backHref: manageDataAssetAddress(identifier),
    entries: body.data.map(({ attributes, meta }) => ({
      when: formatLondonDateTime(meta.systemCreatedDateTime) ?? notAvailable,
      lines: changeLines(attributes),
      madeBy: madeBy(attributes, meta)
    })),
    pagination: listPagination(historyAddress(identifier), page, totalPages)
  }
}
