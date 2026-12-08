/**
 * The sections of a data asset that the overview's task list shows (UI-PAGES.md
 * section 5.3), each a page about one part of it, in the order of the task
 * list. The overview, the section summaries and (from U19) the check before
 * publishing use the same list, so a section is named and grouped in one
 * place.
 *
 * A required section is complete when none of the publication checks for it is
 * outstanding (UD20, section 3.3). An optional one is complete when it has
 * anything in it.
 * @typedef {object} Section
 * @property {string} path - the section summary's address after the manage
 * address
 * @property {string} title - the name on the task list and the summary
 * @property {string} group - the task list's group heading
 * @property {boolean} isOptional
 * @property {string[]} members - the members of the data asset that the
 * publication checks name for this section (UI-PAGES.md section 3.3)
 * @property {string[]} attributes - attributes that show the section has been
 * started
 * @property {string[]} relationships - relationships that show it has been
 * started
 */

const describeGroup = 'Describe the data asset'
const responsibilityGroup = 'Responsibility and access'
const optionalGroup = 'Optional'
// The section's address, and the member and relationship that hold its records
const distributionsName = 'distributions'

/** @type {Section[]} */
export const sections = [
  {
    path: 'about',
    title: 'About the data asset',
    group: describeGroup,
    isOptional: false,
    members: ['dataAssetType', 'domain', 'metadataDate'],
    attributes: ['titleName', 'description', 'versionNumber'],
    relationships: ['dataAssetType', 'domain']
  },
  {
    path: 'classification',
    title: 'Categories, keywords and jurisdictions',
    group: describeGroup,
    isOptional: false,
    members: ['categories', 'keywords', 'jurisdictions'],
    attributes: [],
    relationships: ['categories', 'keywords', 'jurisdictions']
  },
  {
    path: 'status',
    title: 'Status and updates',
    group: describeGroup,
    isOptional: false,
    members: ['lifecycleState', 'updateFrequency'],
    attributes: [],
    relationships: ['lifecycleState', 'updateFrequency']
  },
  {
    path: 'access-and-provenance',
    title: 'Access rights and provenance',
    group: describeGroup,
    isOptional: false,
    members: ['accessRightsDescription', 'provenanceDescription', 'creator'],
    attributes: ['accessRightsDescription', 'provenanceDescription'],
    relationships: ['creator']
  },
  {
    path: 'dates',
    title: 'Dates and coverage',
    group: describeGroup,
    isOptional: false,
    members: [
      'creationDate',
      'modificationDate',
      'validFromDate',
      'acceptanceDate',
      'validToDate',
      'coverageEndDate'
    ],
    attributes: [
      'creationDate',
      'modificationDate',
      'validFromDate',
      'validToDate',
      'coverageStartDate',
      'coverageEndDate',
      'spatialCoverageDescription'
    ],
    relationships: []
  },
  {
    path: 'responsibility',
    title: 'Who is responsible',
    group: responsibilityGroup,
    isOptional: false,
    members: ['governanceAssignments'],
    attributes: [],
    relationships: ['governanceAssignments', 'custodians', 'deliveryGroup']
  },
  {
    path: distributionsName,
    title: 'Distributions',
    group: responsibilityGroup,
    isOptional: false,
    members: [distributionsName],
    attributes: [],
    relationships: [distributionsName]
  },
  {
    path: 'information-asset',
    title: 'Information asset',
    group: responsibilityGroup,
    isOptional: false,
    members: ['informationAsset'],
    attributes: [],
    relationships: ['informationAsset']
  },
  {
    path: 'related-resources',
    title: 'Related resources',
    group: optionalGroup,
    isOptional: true,
    members: [],
    attributes: [],
    relationships: ['dataAssetRelationships']
  },
  {
    path: 'review',
    title: 'Review',
    group: optionalGroup,
    isOptional: true,
    // A next review date before the last review is a publication check
    members: ['nextReviewDate'],
    attributes: ['lastReviewedDate', 'nextReviewDate'],
    relationships: []
  }
]

/**
 * @param {string} path - a section's address after the manage address
 * @returns {Section|undefined}
 */
export function sectionForPath(path) {
  return sections.find((section) => section.path === path)
}

/**
 * The section a publication check's member belongs to. A distribution's
 * member is `distributions/<id>/<member>`, so only its first part counts.
 * @param {string} member - a check's `meta.member`
 * @returns {Section|undefined} nothing when the UI doesn't know the member
 */
export function sectionForMember(member) {
  const [first] = member.split('/')
  return sections.find((section) => section.members.includes(first))
}
