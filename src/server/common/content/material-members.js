/**
 * The members of a data asset that are material (UD15): changing one sends a
 * published data asset back to Draft (rules, section 4). The UI keeps a copy
 * only for the wording of a warning, such as "Saving a change will take this
 * data asset out of the catalogue until you publish it again". It decides
 * nothing: the API decides what a change does, and says so in
 * `meta.returnedToDraft`. A test compares this list with the `x-material`
 * members in the pinned copy of the backend's OpenAPI document, so it can't
 * drift.
 *
 * The names are the API's: attributes and relationships of a data asset.
 */
export const materialMembers = new Set([
  'titleName',
  'description',
  'accessRightsDescription',
  'provenanceDescription',
  'creationDate',
  'acceptanceDate',
  'modificationDate',
  'validFromDate',
  'publicationState',
  'dataAssetType',
  'domain',
  'lifecycleState',
  'updateFrequency',
  'creator',
  'informationAsset',
  'categories',
  'keywords',
  'jurisdictions',
  'distributions',
  'governanceAssignments',
  'custodians'
])

/** What saving will do to a published data asset (UI-PAGES.md section 1) */
export const savingTakesItOut =
  'Saving a change will take this data asset out of the catalogue until you publish it again.'
export const savingSeenAtOnce =
  'Catalogue users will see this change as soon as you save it.'

/**
 * The warning for a page that has both kinds of answer: it names the material
 * ones.
 * @param {string[]} labels - the questions whose answers are material
 * @returns {string}
 */
export function namedChangeWarning(labels) {
  const names = labels.map((label) => `“${label}”`).join(' or ')
  return `Changing your answer to ${names} will take this data asset out of the catalogue until you publish it again.`
}

/**
 * @param {string} member - a data asset's attribute or relationship
 * @returns {boolean}
 */
export function isMaterialMember(member) {
  return materialMembers.has(member)
}

/** What a page's answers amount to: see `materialityOf` */
export const materiality = Object.freeze({
  all: 'all',
  some: 'some',
  none: 'none'
})

/**
 * Whether the answers on a page are all material, some are, or none is, which
 * decides the warning on a published data asset (UI-PAGES.md section 1).
 * @param {string[][]} answers - for each answer the page can change, the
 * members it saves
 * @returns {'all'|'some'|'none'}
 */
export function materialityOf(answers) {
  const flags = answers.map((members) => members.some(isMaterialMember))

  if (flags.length > 0 && flags.every(Boolean)) {
    return materiality.all
  }
  return flags.some(Boolean) ? materiality.some : materiality.none
}
