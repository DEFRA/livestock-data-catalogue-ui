import { getReferenceList } from '#/server/common/helpers/catalogue-api/reference-data.js'
import { recordNames } from '#/server/common/helpers/data-assets/names.js'

/**
 * The lists of names the data asset page shows (UI-PAGES.md section 4.3): 13
 * reference lists, kept for 5 minutes (UD11), and the organisations, which are
 * a paged list. They don't depend on the data asset, so they are read with it.
 */

const referenceListNames = [
  'dataAssetTypes',
  'domains',
  'categories',
  'jurisdictions',
  'dataAssetLifecycleStates',
  'updateFrequencies',
  'securityClassifications',
  'relationshipTypes',
  'distributionTypes',
  'accessMethods',
  'distributionFormats',
  'authenticationMethods',
  'licences'
]

function byId(records) {
  return new Map(records.map((record) => [record.id, record]))
}

/**
 * @param {ReturnType<import('#/server/common/helpers/catalogue-api/client.js').createCatalogueApiClient>} client
 * @returns {Promise<Record<string, Map<string, { name?: string }>>>} each list
 * as a map from a code (or an organisation's ID) to its record, in the list's
 * order. A reference value also has its other attributes, such as a licence's
 * version and a format's media type
 */
export async function loadDataAssetLists(client) {
  const [referenceLists, organisationNames] = await Promise.all([
    Promise.all(
      referenceListNames.map((name) => getReferenceList(client, name))
    ),
    recordNames(client, '/v1/organisations')
  ])

  return {
    ...Object.fromEntries(
      referenceListNames.map((name, index) => [
        name,
        byId(referenceLists[index])
      ])
    ),
    organisations: new Map(
      [...organisationNames].map(([id, name]) => [id, { id, name }])
    )
  }
}
