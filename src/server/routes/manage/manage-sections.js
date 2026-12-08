import { recordNames } from '#/server/common/helpers/data-assets/names.js'
import { organisationsPath } from '#/server/common/helpers/forms/api-paths.js'
import { datesRows, reviewRows } from './sections/dates-review-rows.js'
import {
  aboutRows,
  accessRows,
  classificationRows,
  statusRows
} from './sections/describe-rows.js'
import { informationAssetRows } from './information-asset/information-asset-rows.js'
import { buildRelatedResourcesPage } from './related-resources/related-view.js'
import { relationshipsInclude } from './related-resources/related-words.js'
import { buildResponsibilityPage } from './responsibility/responsibility-view.js'
import {
  buildDistributionsPage,
  loadDistributionExtras
} from './distributions/distribution-view.js'
import { summaryInclude } from './distributions/distribution-words.js'

/**
 * The sections of a data asset (UI-PAGES.md sections 5.3 and 5.4): the one
 * table that the overview's task list, the section summaries and (from U19)
 * the check before publishing use. A section is named, grouped, built and
 * described here and nowhere else, so building the summary of a new section is
 * one edit to its entry: give it a `summary` and set `isBuilt`.
 *
 * A required section is complete when none of the publication checks for it is
 * outstanding (UD20, section 3.3). An optional one is complete when it has
 * anything in it.
 *
 * `isBuilt` says the section's summary page exists. A link to a section that
 * isn't built is left out (see manage-pages.js), it has no route, and a test
 * fails if `isBuilt` and `summary` disagree, or if a built section has no route
 * or an unbuilt one has.
 * @typedef {object} SectionSummary
 * @property {string} [include] - what `GET /v1/data-assets/{identifier}` is
 * asked to include
 * @property {string[]} listNames - the reference lists the rows name codes
 * from
 * @property {boolean} [isManagerOnly] - `include` asks for something the API
 * gives only to those who manage the data asset, so it refuses anyone else with
 * `INVALID_QUERY_PARAMETER`, which the page shows as "Page not found"
 * @property {boolean} [hasRecordReview] - the summary has the "Record a
 * review" button
 * @property {(context: object) => object[]} [rows] - builds the rows of the
 * standard summary
 * @property {string} [template] - the page's own template, when the summary
 * isn't a list of rows (the default is the standard summary's)
 * @property {(context: object) => object} [buildPage] - builds what that
 * template shows, from the data asset, the names, `extra`, the links and the
 * messages. It must be set with `template`
 * @property {(client: object, identifier: string) => Promise<unknown>} [loadMore]
 * - reads more that `buildPage` needs, which it is given as `extra`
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
 * @property {boolean} isBuilt - whether the summary page exists
 * @property {string} pullRequest - the plan item that builds the summary
 * @property {SectionSummary} [summary] - what the summary page needs, for a
 * section that is built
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
    relationships: ['dataAssetType', 'domain'],
    isBuilt: true,
    pullRequest: 'U14',
    summary: {
      include: 'organisation',
      listNames: ['dataAssetTypes', 'domains'],
      rows: aboutRows
    }
  },
  {
    path: 'classification',
    title: 'Categories, keywords and jurisdictions',
    group: describeGroup,
    isOptional: false,
    members: ['categories', 'keywords', 'jurisdictions'],
    attributes: [],
    relationships: ['categories', 'keywords', 'jurisdictions'],
    isBuilt: true,
    pullRequest: 'U14',
    summary: {
      include: 'keywords',
      listNames: ['categories', 'jurisdictions'],
      rows: classificationRows
    }
  },
  {
    path: 'status',
    title: 'Status and updates',
    group: describeGroup,
    isOptional: false,
    members: ['lifecycleState', 'updateFrequency'],
    attributes: [],
    relationships: ['lifecycleState', 'updateFrequency'],
    isBuilt: true,
    pullRequest: 'U14',
    summary: {
      listNames: ['dataAssetLifecycleStates', 'updateFrequencies'],
      rows: statusRows
    }
  },
  {
    path: 'access-and-provenance',
    title: 'Access rights and provenance',
    group: describeGroup,
    isOptional: false,
    members: ['accessRightsDescription', 'provenanceDescription', 'creator'],
    attributes: ['accessRightsDescription', 'provenanceDescription'],
    relationships: ['creator'],
    isBuilt: true,
    pullRequest: 'U14',
    summary: { include: 'creator', listNames: [], rows: accessRows }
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
    relationships: [],
    isBuilt: true,
    pullRequest: 'U14',
    summary: { listNames: [], rows: datesRows }
  },
  {
    path: 'responsibility',
    title: 'Who is responsible',
    group: responsibilityGroup,
    isOptional: false,
    members: ['governanceAssignments'],
    attributes: [],
    relationships: ['governanceAssignments', 'custodians', 'deliveryGroup'],
    isBuilt: true,
    pullRequest: 'U16',
    summary: {
      // Its own page, with cards, a table and the actions of the people who
      // may assign roles (UI-PAGES.md section 5.6)
      include:
        'deliveryGroup,governanceAssignments,governanceAssignments.person,custodians,custodians.organisation',
      listNames: [],
      template: 'manage/responsibility/summary',
      buildPage: buildResponsibilityPage,
      // The organisation of each person is named from the organisations
      loadMore: (client) => recordNames(client, organisationsPath)
    }
  },
  {
    path: distributionsName,
    title: 'Distributions',
    group: responsibilityGroup,
    isOptional: false,
    members: [distributionsName],
    attributes: [],
    relationships: [distributionsName],
    isBuilt: true,
    pullRequest: 'U17',
    summary: {
      // Its own page, with a card for each distribution (UI-PAGES.md section 5.7)
      include: summaryInclude,
      listNames: [],
      template: 'manage/distributions/summary',
      buildPage: buildDistributionsPage,
      // The names of what a distribution is described with, and which checks
      // are outstanding for each
      loadMore: loadDistributionExtras
    }
  },
  {
    path: 'information-asset',
    title: 'Information asset',
    group: responsibilityGroup,
    isOptional: false,
    members: ['informationAsset'],
    attributes: [],
    relationships: ['informationAsset'],
    isBuilt: true,
    pullRequest: 'U18',
    summary: {
      include: 'informationAsset',
      listNames: ['securityClassifications'],
      rows: informationAssetRows
    }
  },
  {
    path: 'related-resources',
    title: 'Related resources',
    group: optionalGroup,
    isOptional: true,
    members: [],
    attributes: [],
    relationships: ['dataAssetRelationships'],
    isBuilt: true,
    pullRequest: 'U18',
    summary: {
      // Its own page, with each related resource under how it is related
      // (UI-PAGES.md section 5.9)
      include: relationshipsInclude,
      listNames: ['relationshipTypes'],
      template: 'manage/related-resources/summary',
      buildPage: buildRelatedResourcesPage
    }
  },
  {
    path: 'review',
    title: 'Review',
    group: optionalGroup,
    isOptional: true,
    // A next review date before the last review is a publication check
    members: ['nextReviewDate'],
    attributes: ['lastReviewedDate', 'nextReviewDate'],
    relationships: [],
    isBuilt: true,
    pullRequest: 'U14',
    summary: {
      include: 'lastReviewedBy,approvedBy',
      isManagerOnly: true,
      hasRecordReview: true,
      listNames: [],
      rows: reviewRows
    }
  }
]

/**
 * @param {string} path - a section's address after the manage address
 * @param {Section[]} [table] - for tests
 * @returns {Section|undefined}
 */
export function sectionForPath(path, table = sections) {
  return table.find((section) => section.path === path)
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
