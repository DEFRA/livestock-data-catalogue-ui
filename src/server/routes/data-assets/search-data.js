import { formErrorsFrom } from '#/server/common/helpers/catalogue-api/form-errors.js'
import { dataAssetListDocument } from '#/server/common/helpers/catalogue-api/response-schemas.js'
import {
  recordNames,
  referenceNames
} from '#/server/common/helpers/data-assets/names.js'
import { searchFilters } from '#/server/common/helpers/data-assets/search-filters.js'

const searchWordsField = { 'filter[search]': { id: 'q' } }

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

export async function loadSearch(client, query) {
  const results = query.searchWordsError
    ? { body: null, searchWordsError: query.searchWordsError }
    : searchDataAssets(client, query)

  const [names, found] = await Promise.all([loadNames(client), results])
  return { ...found, names }
}
