import { exampleResponse } from './openapi.js'

/**
 * The contract's example of a published data asset, completed with every
 * record `include` can add, as the data asset page asks for them (UD17). The
 * contract's examples show only some of the included records, so this adds the
 * rest in the shapes its schemas give. Made-up data only: example.gov.uk and
 * obviously fake IDs.
 */

export const dataAssetIdentifier = 'DA11111'
export const dataAssetPath = `/v1/data-assets/${dataAssetIdentifier}`

const id = (number) =>
  `00000000-0000-4000-8000-${String(number).padStart(12, '0')}`

export const ids = Object.freeze({
  agency: id(1),
  custodianAgency: id(2),
  deliveryGroup: id(101),
  steward: id(201),
  owner: id(202),
  previousSteward: id(203),
  futureSteward: id(204),
  creator: id(205),
  reviewer: id(206),
  informationAsset: id(401),
  keyword: id(301),
  welshKeyword: id(302),
  apiDistribution: id(601),
  streamDistribution: id(602),
  dataService: id(501)
})

function link(type, linkedId) {
  return { data: { type, id: linkedId } }
}

function resource(type, resourceId, attributes, relationships, meta) {
  return {
    type,
    id: resourceId,
    attributes,
    ...(relationships ? { relationships } : {}),
    ...(meta ? { meta } : {})
  }
}

function person({ personId, name, email, status = 'found' }) {
  return resource(
    'people',
    personId,
    { name, ...(email === undefined ? {} : { emailAddressReference: email }) },
    { organisation: link('organisations', ids.agency) },
    { directoryStatus: status }
  )
}

function assignment(assignmentId, personId, roleCode, period = {}) {
  return resource(
    'dataAssetGovernanceAssignments',
    assignmentId,
    { effectiveFromDate: '2026-01-15', withdrawnFlag: false, ...period },
    {
      person: link('people', personId),
      governanceRole: link('dataAssetGovernanceRoles', roleCode)
    }
  )
}

function relationship(relationshipId, typeCode, target, description) {
  const isDataAsset = target.startsWith('DA')
  return resource(
    'dataAssetRelationships',
    relationshipId,
    {
      targetResourceIdentifier: target,
      ...(description ? { description } : {})
    },
    {
      relationshipType: link('relationshipTypes', typeCode),
      target: isDataAsset ? link('dataAssets', target) : { data: null }
    }
  )
}

function dataAssetTarget(identifier, title, state) {
  return resource(
    'dataAssets',
    identifier,
    { titleName: title },
    { publicationState: link('publicationStates', state) }
  )
}

function buildDistributions() {
  return [
    resource(
      'distributions',
      ids.apiDistribution,
      {
        name: 'Example Movements API',
        description: 'Movements as JSON over HTTPS',
        accessReference: 'https://api.example.gov.uk/movements',
        downloadReference: 'https://data.example.gov.uk/movements.json',
        versionNumber: '2.0',
        byteSizeQuantity: 2500000
      },
      {
        distributionType: link('distributionTypes', 'API'),
        accessMethod: link('accessMethods', 'REST_API'),
        distributionFormat: link('distributionFormats', 'JSON'),
        authenticationMethod: link('authenticationMethods', 'OAUTH2'),
        licence: link('licences', 'OGL'),
        dataService: link('dataServices', ids.dataService)
      }
    ),
    resource(
      'distributions',
      ids.streamDistribution,
      {
        name: 'Example Movements Events',
        description: 'Movement events as they happen',
        accessReference: 'http://events.example.gov.uk/guide',
        brokerReference: 'amqps://broker.example.gov.uk:5671',
        topicName: 'example.movements'
      },
      {
        distributionType: link('distributionTypes', 'EVENT_STREAM'),
        accessMethod: link('accessMethods', 'EVENT_BUS'),
        distributionFormat: link('distributionFormats', 'CSV'),
        authenticationMethod: link('authenticationMethods', 'NONE'),
        licence: link('licences', 'NOT_APPLICABLE'),
        dataService: { data: null }
      }
    )
  ]
}

/**
 * A published data asset as a catalogue user reads it with the page's
 * `include`, or as a manager reads it.
 * @param {object} [options]
 * @param {boolean} [options.canManage] - the user manages it: `meta.permissions`
 * says so, and the API also returns previous, future and withdrawn
 * responsibilities, which the page must leave out
 * @param {string} [options.state] - PUBLISHED, DEPRECATED, DRAFT or RETIRED
 * @returns {object} the response body
 */
export function dataAssetDocument({
  canManage = false,
  state = 'PUBLISHED'
} = {}) {
  const { body } = exampleResponse(
    '/v1/data-assets/{dataAssetIdentifier}',
    'get',
    200,
    'publishedForManager'
  )
  const { data } = body
  const { relationships } = data
  // Built for each call, so a test that changes one never changes another
  const distributions = buildDistributions()

  delete relationships.approvedBy
  Object.assign(data.attributes, {
    coverageEndDate: '2026-06-30',
    validToDate: '2030-12-31'
  })
  data.meta.permissions = {
    canManage,
    canAssignRoles: false,
    canPublish: false,
    canDeprecate: false,
    canRetire: false,
    canDelete: false
  }
  Object.assign(relationships, {
    publicationState: link('publicationStates', state),
    dataAssetType: link('dataAssetTypes', 'MASTER_DATA'),
    creator: link('people', ids.creator),
    lastReviewedBy: link('people', ids.reviewer),
    categories: {
      data: [
        { type: 'categories', id: 'MOVEMENT' },
        { type: 'categories', id: 'HEALTH' }
      ]
    },
    keywords: {
      data: [
        { type: 'keywords', id: ids.keyword },
        { type: 'keywords', id: ids.welshKeyword }
      ]
    },
    distributions: {
      data: distributions.map(({ type, id: distributionId }) => ({
        type,
        id: distributionId
      }))
    },
    governanceAssignments: { data: [] },
    custodians: { data: [link('dataAssetCustodians', id(801)).data] },
    dataAssetRelationships: { data: [] }
  })

  const assignments = [
    assignment(id(701), ids.steward, 'DATA_STEWARD'),
    assignment(id(702), ids.owner, 'DATA_OWNER'),
    ...(canManage
      ? [
          assignment(id(703), ids.previousSteward, 'DATA_STEWARD', {
            effectiveFromDate: '2020-01-01',
            effectiveToDate: '2021-01-01'
          }),
          assignment(id(704), ids.futureSteward, 'DATA_STEWARD', {
            effectiveFromDate: '2999-01-01'
          }),
          assignment(id(705), ids.previousSteward, 'DATA_OWNER', {
            withdrawnFlag: true
          })
        ]
      : [])
  ]
  relationships.governanceAssignments.data = assignments.map(
    ({ type, id: assignmentId }) => ({ type, id: assignmentId })
  )

  const relationshipRecords = [
    relationship(id(901), 'DERIVED_FROM', 'DA11112'),
    relationship(
      id(902),
      'DERIVED_FROM',
      'https://www.example.gov.uk/guidance',
      'Collection guidance'
    ),
    relationship(id(903), 'DERIVED_FROM', 'DA11114'),
    relationship(id(904), 'DERIVED_FROM', 'http://www.example.gov.uk/plain'),
    relationship(id(905), 'DERIVED_FROM', 'DA11115')
  ]
  relationships.dataAssetRelationships.data = relationshipRecords.map(
    ({ type, id: relationshipId }) => ({ type, id: relationshipId })
  )
  relationships.deliveryGroup = link('deliveryGroups', ids.deliveryGroup)
  relationships.informationAsset = link(
    'informationAssets',
    ids.informationAsset
  )

  body.included = [
    ...body.included,
    resource(
      'organisations',
      ids.custodianAgency,
      { name: 'Example Custodian Agency' },
      { organisationType: link('organisationTypes', 'EXECUTIVE_AGENCY') }
    ),
    resource('deliveryGroups', ids.deliveryGroup, {
      name: 'Example Delivery Group'
    }),
    resource(
      'informationAssets',
      ids.informationAsset,
      {
        name: 'Example Information Asset',
        retentionPeriodDescription: 'Kept for 7 years after the last change'
      },
      { securityClassification: link('securityClassifications', 'OFFICIAL') }
    ),
    resource('people', ids.creator, { name: 'Example Creator' }, undefined, {
      directoryStatus: 'found'
    }),
    resource('people', ids.reviewer, { name: 'Example Reviewer' }, undefined, {
      directoryStatus: 'found'
    }),
    person({
      personId: ids.steward,
      name: 'Example Steward',
      email: 'example.steward@example.gov.uk'
    }),
    person({
      personId: ids.owner,
      name: 'Example Owner',
      email: 'example.owner@example.gov.uk'
    }),
    person({
      personId: ids.previousSteward,
      name: 'Example Previous Steward',
      email: 'example.previous@example.gov.uk'
    }),
    person({
      personId: ids.futureSteward,
      name: 'Example Future Steward',
      email: 'example.future@example.gov.uk'
    }),
    ...assignments,
    resource('keywords', ids.keyword, { name: 'Movement', languageCode: 'en' }),
    resource('keywords', ids.welshKeyword, {
      name: 'Symudiad',
      languageCode: 'cy'
    }),
    ...distributions,
    resource('dataServices', ids.dataService, {
      titleName: 'Example Movements Service',
      endpointReference: 'https://api.example.gov.uk/'
    }),
    resource(
      'dataAssetCustodians',
      id(801),
      { effectiveFromDate: '2026-01-15', withdrawnFlag: false },
      { organisation: link('organisations', ids.custodianAgency) }
    ),
    ...relationshipRecords,
    dataAssetTarget('DA11112', 'Example Source Data', 'PUBLISHED'),
    // A manager gets targets they can't see as an identifier only, and ones
    // that are drafts or retired with their state
    dataAssetTarget('DA11114', 'Example Hidden Draft', 'DRAFT'),
    { type: 'dataAssets', id: 'DA11115' }
  ]

  return body
}

/**
 * The included record of a type and ID, so a test can change it.
 * @param {object} body - from dataAssetDocument
 * @param {string} type
 * @param {string} recordId
 * @returns {object}
 */
export function includedRecord(body, type, recordId) {
  const record = body.included.find(
    (entry) => entry.type === type && entry.id === recordId
  )
  if (!record) {
    throw new Error(`The fixture has no included ${type} ${recordId}`)
  }
  return record
}
