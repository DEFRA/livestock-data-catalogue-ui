import { searchFilters } from './search-filters.js'

const searchPath = '/data-assets'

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
