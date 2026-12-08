import { statusCodes } from '#/server/common/constants/status-codes.js'
import { searchAddress } from '#/server/common/helpers/data-assets/search-address.js'
import { loadSearch } from './search-data.js'
import { readSearchQuery, searchQuerySchema } from './search-query.js'
import { buildSearchView, keepKnownValues } from './search-view.js'

/**
 * Whether the page asked for is past the last. With no results at all, page 1
 * is the only page.
 */
function isPastLastPage(body, page) {
  return (
    body !== null && page > 1 && page > Math.max(body.meta.page.totalPages, 1)
  )
}

function backToFirstPage(h, searchWords, selected) {
  return h
    .redirect(searchAddress({ searchWords, selected }))
    .code(statusCodes.seeOther)
}

/**
 * Search and filter published and deprecated data assets (UI-PAGES.md section
 * 4.2). The words and filters are in the address (UD10), so results can be
 * bookmarked, and the page never logs them: the request log keeps the path
 * only, and nothing here writes the words anywhere.
 */
export const searchController = {
  method: 'GET',
  path: '/data-assets',
  options: {
    validate: { query: searchQuerySchema }
  },
  async handler(request, h) {
    const query = readSearchQuery(request.query)
    if (!query.hasValidPage) {
      return backToFirstPage(h, query.searchWords, query.selected)
    }

    const { body, searchWordsError, names } = await loadSearch(
      request.catalogueApi,
      query
    )
    const selected = keepKnownValues(query.selected, names)
    if (isPastLastPage(body, query.page)) {
      return backToFirstPage(h, query.searchWords, selected)
    }

    const view = h.view(
      'data-assets/search',
      buildSearchView({ query, selected, body, names, searchWordsError })
    )
    return searchWordsError ? view.code(statusCodes.badRequest) : view
  }
}
