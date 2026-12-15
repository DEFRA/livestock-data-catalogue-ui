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

export const savingTakesItOut =
  'Saving a change will take this data asset out of the catalogue until you publish it again.'
export const savingSeenAtOnce =
  'Catalogue users will see this change as soon as you save it.'

export function namedChangeWarning(labels) {
  const names = labels.map((label) => `“${label}”`).join(' or ')
  return `Changing your answer to ${names} will take this data asset out of the catalogue until you publish it again.`
}

export function isMaterialMember(member) {
  return materialMembers.has(member)
}

export const materiality = Object.freeze({
  all: 'all',
  some: 'some',
  none: 'none'
})

export function materialityOf(answers) {
  const flags = answers.map((members) => members.some(isMaterialMember))

  if (flags.length > 0 && flags.every(Boolean)) {
    return materiality.all
  }
  return flags.some(Boolean) ? materiality.some : materiality.none
}
