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

const describeGroup = 'Describe the data asset'
const responsibilityGroup = 'Responsibility and access'
const optionalGroup = 'Optional'
const distributionsName = 'distributions'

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
      include:
        'deliveryGroup,governanceAssignments,governanceAssignments.person,custodians,custodians.organisation',
      listNames: [],
      template: 'manage/responsibility/summary',
      buildPage: buildResponsibilityPage,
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
      include: summaryInclude,
      listNames: [],
      template: 'manage/distributions/summary',
      buildPage: buildDistributionsPage,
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

export function sectionForPath(path, table = sections) {
  return table.find((section) => section.path === path)
}

export function sectionForMember(member) {
  const [first] = member.split('/')
  return sections.find((section) => section.members.includes(first))
}
