import { referenceLists } from '#/server/common/helpers/catalogue-api/reference-data.js'

export const referenceListsAddress = '/admin/reference-lists'

const apiPrefix = '/v1/'

const listNames = {
  organisationTypes: 'Organisation types',
  dataAssetTypes: 'Data asset types',
  domains: 'Domains',
  dataAssetLifecycleStates: 'Data asset lifecycle states',
  publicationStates: 'Publication states',
  categories: 'Categories',
  jurisdictions: 'Jurisdictions',
  dataAssetGovernanceRoles: 'Data asset governance roles',
  distributionTypes: 'Distribution types',
  accessMethods: 'Access methods',
  distributionFormats: 'Distribution formats',
  authenticationMethods: 'Authentication methods',
  licences: 'Licences',
  updateFrequencies: 'Update frequencies',
  relationshipTypes: 'Relationship types',
  securityClassifications: 'Security classifications'
}

const codeLists = new Set([
  'updateFrequencies',
  'relationshipTypes',
  'securityClassifications'
])

const listsWithoutDescription = new Set(['licences'])

const addressMember = (id, label) => ({ id, label, kind: 'address' })
const textMember = (id, label, example) => ({
  id,
  label,
  kind: 'text',
  example
})

const extraMembers = {
  categories: [addressMember('vocabularyReference', 'Vocabulary address')],
  jurisdictions: [addressMember('reference', 'Address')],
  distributionFormats: [textMember('mediaType', 'Media type', 'text/csv')],
  licences: [
    textMember('versionNumber', 'Version', '3.0'),
    addressMember('reference', 'Address')
  ]
}

export const referenceListPages = Object.freeze(
  Object.entries(referenceLists).map(([key, path]) => ({
    key,
    slug: path.slice(apiPrefix.length),
    path,
    name: listNames[key],
    canAdd: !codeLists.has(key),
    hasDescription: !listsWithoutDescription.has(key),
    extras: extraMembers[key] ?? []
  }))
)

export const listSlugs = referenceListPages.map(({ slug }) => slug)
export const addableSlugs = referenceListPages
  .filter(({ canAdd }) => canAdd)
  .map(({ slug }) => slug)

export function pageForSlug(slug) {
  return referenceListPages.find((page) => page.slug === slug)
}

export function listAddress(page) {
  return `${referenceListsAddress}/${page.slug}`
}
