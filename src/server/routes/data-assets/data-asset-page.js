import { dataAssetPath } from '#/server/common/helpers/catalogue-api/path-patterns.js'
import { dataAssetDocument } from '#/server/common/helpers/catalogue-api/response-schemas.js'
import { loadDataAssetLists } from './data-asset-lists.js'
import { buildDataAssetPage } from './data-asset-view.js'

/**
 * Reading a data asset for its page in the catalogue (UI-PAGES.md section 4.3).
 * The catalogue page and the managers' preview (section 5.12) show the same
 * page, so they read and build it in one place.
 */

// Everything the page shows, in one call. Not `approvedBy`, which the API gives
// to managers only and which the page never shows or asks for
const include = [
  'organisation',
  'deliveryGroup',
  'informationAsset',
  'creator',
  'lastReviewedBy',
  'keywords',
  'distributions',
  'distributions.dataService',
  'governanceAssignments',
  'governanceAssignments.person',
  'custodians',
  'custodians.organisation',
  'dataAssetRelationships',
  'dataAssetRelationships.target'
].join(',')

/**
 * Reads a data asset with everything the page shows.
 * @param {ReturnType<import('#/server/common/helpers/catalogue-api/client.js').createCatalogueApiClient>} client
 * @param {string} identifier - checked against its pattern by the route
 * @returns {Promise<{ data: object, included?: object[] }>} the API's answer
 */
export async function readDataAssetDocument(client, identifier) {
  const { body } = await client.get(dataAssetPath(identifier), {
    query: { include },
    schema: dataAssetDocument
  })
  return body
}

/**
 * Builds what the page shows. It reads the lists of names, which don't depend
 * on the data asset, so call it only for a data asset the user may see.
 * @param {ReturnType<import('#/server/common/helpers/catalogue-api/client.js').createCatalogueApiClient>} client
 * @param {{ data: object, included?: object[] }} document - from
 * `readDataAssetDocument`
 */
export async function buildCatalogueDataAssetPage(client, document) {
  const lists = await loadDataAssetLists(client)
  return buildDataAssetPage(document, lists)
}
