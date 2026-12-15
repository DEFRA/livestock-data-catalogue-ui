import { getReferenceList } from '#/server/common/helpers/catalogue-api/reference-data.js'
import { recordNames } from '#/server/common/helpers/data-assets/names.js'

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
