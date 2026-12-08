import { referenceLists } from '#/server/common/helpers/catalogue-api/reference-data.js'

/**
 * The 16 reference lists the administration pages show (UI-PAGES.md section
 * 6.5), one page each, found by the end of their API address, such as
 * `organisation-types` for /v1/organisation-types. 13 take new values; the 3
 * code lists are set in the service's code and are read only.
 */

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

// A licence has no description (Q17)
const listsWithoutDescription = new Set(['licences'])

const addressMember = (id, label) => ({ id, label, kind: 'address' })
const textMember = (id, label, example) => ({
  id,
  label,
  kind: 'text',
  example
})

/**
 * The members a list's values have besides their code, name and description.
 * An `address` is a web address, shown as a link only when it is `https`
 * (UD19). All are optional in the API.
 */
const extraMembers = {
  categories: [addressMember('vocabularyReference', 'Vocabulary address')],
  jurisdictions: [addressMember('reference', 'Address')],
  distributionFormats: [textMember('mediaType', 'Media type', 'text/csv')],
  licences: [
    textMember('versionNumber', 'Version', '3.0'),
    addressMember('reference', 'Address')
  ]
}

/**
 * @typedef {object} ReferenceListPage
 * @property {string} key - the list's name in `referenceLists`, such as
 * `domains`, which is also its JSON:API type
 * @property {string} slug - the list's address: `/admin/reference-lists/{slug}`
 * @property {string} path - the API's address of the list
 * @property {string} name - what the pages call the list
 * @property {boolean} canAdd - whether it takes new values
 * @property {boolean} hasDescription - whether its values have a description
 * @property {{ id: string, label: string, kind: 'address'|'text', example?: string }[]} extras
 */

/** @type {readonly ReferenceListPage[]} */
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

/**
 * @param {string} slug - already checked to be one of `listSlugs`
 * @returns {ReferenceListPage}
 */
export function pageForSlug(slug) {
  return referenceListPages.find((page) => page.slug === slug)
}

/**
 * @param {ReferenceListPage} page
 * @returns {string} the list's page
 */
export function listAddress(page) {
  return `${referenceListsAddress}/${page.slug}`
}
