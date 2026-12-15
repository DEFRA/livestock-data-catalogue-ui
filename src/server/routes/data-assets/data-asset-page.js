import { dataAssetPath } from '#/server/common/helpers/catalogue-api/path-patterns.js'
import { dataAssetDocument } from '#/server/common/helpers/catalogue-api/response-schemas.js'
import { loadDataAssetLists } from './data-asset-lists.js'
import { buildDataAssetPage } from './data-asset-view.js'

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

export async function readDataAssetDocument(client, identifier) {
  const { body } = await client.get(dataAssetPath(identifier), {
    query: { include },
    schema: dataAssetDocument
  })
  return body
}

export async function buildCatalogueDataAssetPage(client, document) {
  const lists = await loadDataAssetLists(client)
  return buildDataAssetPage(document, lists)
}
