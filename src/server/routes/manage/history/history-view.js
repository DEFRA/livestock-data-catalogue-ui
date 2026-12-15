import { formatLondonDateTime } from '#/server/common/helpers/format-date-time.js'
import {
  listPageTitle,
  listPagination
} from '#/server/common/helpers/forms/list-pages.js'
import { manageDataAssetAddress } from '../manage-paths.js'
import { changeLines, madeBy } from './change-words.js'

const notAvailable = 'Time not available'
export const historyPath = 'history'

export function historyAddress(identifier) {
  return manageDataAssetAddress(identifier, historyPath)
}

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
