import { searchFilters } from './search-filters.js'

const searchPath = '/data-assets'

/**
 * The address of the search page for some search words, filters and a page.
 * Everything is encoded, and only the known filters are written, so no other
 * parameter can reach an address.
 * @param {object} search
 * @param {string} [search.searchWords]
 * @param {Record<string, string[]>} [search.selected] - values by parameter
 * @param {number} [search.page] - left out for page 1
 * @returns {string} for example /data-assets?q=cattle&domain=ANIMAL
 */
export function searchAddress({ searchWords, selected = {}, page = 1 }) {
  const parameters = new URLSearchParams()

  if (searchWords) {
    parameters.set('q', searchWords)
  }
  for (const { parameter } of searchFilters) {
    for (const value of selected[parameter] ?? []) {
      parameters.append(parameter, value)
    }
  }
  if (page > 1) {
    parameters.set('page', String(page))
  }

  const query = parameters.toString()
  return query ? `${searchPath}?${query}` : searchPath
}
