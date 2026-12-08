import { formErrorsFrom } from '#/server/common/helpers/catalogue-api/form-errors.js'
import { dataAssetListDocument } from '#/server/common/helpers/catalogue-api/response-schemas.js'
import {
  recordNames,
  referenceNames
} from '#/server/common/helpers/data-assets/names.js'
import { searchFilters } from '#/server/common/helpers/data-assets/search-filters.js'

/**
 * What the search page reads from the API (UI-PAGES.md section 4.2): the
 * results of the search, and the names the page shows, which don't depend on
 * the results, so they are all asked for together.
 */

const searchWordsField = { 'filter[search]': { id: 'q' } }

/**
 * The query of the API call. Each filter's values are joined with commas, so
 * values within a filter widen the results and different filters narrow them.
 * Search words and values were checked by readSearchQuery, and a parameter
 * left out is not sent.
 * @param {ReturnType<import('./search-query.js').readSearchQuery>} query
 */
function apiQueryFor({ searchWords, selected, page }) {
  return {
    'filter[search]': searchWords || undefined,
    ...Object.fromEntries(
      searchFilters.map(({ parameter, apiFilter }) => [
        `filter[${apiFilter}]`,
        selected[parameter].length > 0
          ? selected[parameter].join(',')
          : undefined
      ])
    ),
    'page[number]': page
  }
}

/**
 * Asks the API for the results. The API also refuses search words over 100
 * characters, counting them its own way, and the page shows that as it shows
 * its own check; any other error is for the problem page.
 */
async function searchDataAssets(client, query) {
  try {
    const { body } = await client.get('/v1/data-assets', {
      query: apiQueryFor(query),
      schema: dataAssetListDocument
    })
    return { body, searchWordsError: null }
  } catch (error) {
    const formErrors = formErrorsFrom(error, searchWordsField)
    if (formErrors === null) {
      throw error
    }
    return { body: null, searchWordsError: formErrors.fieldErrors.q.text }
  }
}

async function loadNames(client) {
  const [dataAssetTypes, domains, categories, organisations, deliveryGroups] =
    await Promise.all([
      referenceNames(client, 'dataAssetTypes'),
      referenceNames(client, 'domains'),
      referenceNames(client, 'categories'),
      recordNames(client, '/v1/organisations'),
      recordNames(client, '/v1/delivery-groups')
    ])

  return { dataAssetTypes, domains, categories, organisations, deliveryGroups }
}

/**
 * @param {ReturnType<import('#/server/common/helpers/catalogue-api/client.js').createCatalogueApiClient>} client
 * @param {ReturnType<import('./search-query.js').readSearchQuery>} query
 * @returns {Promise<{ body: object|null, searchWordsError: string|null, names: Awaited<ReturnType<typeof loadNames>> }>}
 * `body` is null when the search words are refused, so there are no results
 */
export async function loadSearch(client, query) {
  const results = query.searchWordsError
    ? { body: null, searchWordsError: query.searchWordsError }
    : searchDataAssets(client, query)

  const [names, found] = await Promise.all([loadNames(client), results])
  return { ...found, names }
}
