import { managePages } from '#/server/routes/manage/manage-pages.js'
import { sections } from '#/server/routes/manage/manage-sections.js'
import { jsonApiMediaType } from './catalogue-api.js'
import { dataAssetDocument, ids } from './data-asset-fixtures.js'

export const identifier = 'DA11115'
export const dataAssetPath = `/v1/data-assets/${identifier}`
export const checksPath = `${dataAssetPath}/publication-checks`

const noPermissions = Object.freeze({
  canManage: true,
  canAssignRoles: false,
  canPublish: false,
  canDeprecate: false,
  canRetire: false,
  canDelete: false
})

const everyPage = () => [...managePages, ...sections]

export function markBuilt(...paths) {
  const pages = paths.map((path) => {
    const page = everyPage().find((entry) => entry.path === path)
    if (!page) {
      throw new Error(`The registry has no manage page ${path}`)
    }
    return page
  })
  const changed = pages.filter((page) => !page.isBuilt)
  for (const page of changed) {
    page.isBuilt = true
  }

  return () => {
    for (const page of changed) {
      page.isBuilt = false
    }
  }
}

export function markNotBuilt(...paths) {
  const pages = everyPage().filter((entry) => paths.includes(entry.path))
  const changed = pages.filter((page) => page.isBuilt)
  for (const page of changed) {
    page.isBuilt = false
  }

  return () => {
    for (const page of changed) {
      page.isBuilt = true
    }
  }
}

export function markEveryPageBuilt() {
  return markBuilt(...everyPage().map(({ path }) => path))
}

export function markNoQuestionPageBuilt() {
  return markNotBuilt(
    ...managePages
      .filter(({ pullRequest }) => pullRequest === 'U15')
      .map(({ path }) => path)
  )
}

export function dataAssetAnswer(body, revision = 3) {
  return [
    JSON.stringify(body),
    {
      status: 200,
      headers: {
        'content-type': jsonApiMediaType,
        etag: `"${revision}"`
      }
    }
  ]
}

export const newDraftChecks = [
  ['ATTRIBUTE_OUTSTANDING', 'accessRightsDescription'],
  ['ATTRIBUTE_OUTSTANDING', 'provenanceDescription'],
  ['ATTRIBUTE_OUTSTANDING', 'creator'],
  ['ATTRIBUTE_OUTSTANDING', 'creationDate'],
  ['ATTRIBUTE_OUTSTANDING', 'modificationDate'],
  ['ATTRIBUTE_OUTSTANDING', 'validFromDate'],
  ['ATTRIBUTE_OUTSTANDING', 'dataAssetType'],
  ['ATTRIBUTE_OUTSTANDING', 'domain'],
  ['ATTRIBUTE_OUTSTANDING', 'lifecycleState'],
  ['ATTRIBUTE_OUTSTANDING', 'updateFrequency'],
  ['CATEGORY_REQUIRED', 'categories'],
  ['KEYWORD_REQUIRED', 'keywords'],
  ['JURISDICTION_REQUIRED', 'jurisdictions'],
  ['DATA_OWNER_REQUIRED', 'governanceAssignments'],
  ['DISTRIBUTION_REQUIRED', 'distributions'],
  ['INFORMATION_ASSET_REQUIRED', 'informationAsset']
]

export function checksAnswer(outstanding = [], recommendations = []) {
  const toCheck = ([code, member]) => ({
    code,
    detail: `A made-up detail for ${member}`,
    member
  })

  return dataAssetAnswer(
    {
      data: {
        type: 'publicationChecks',
        id: identifier,
        attributes: {
          outstandingChecks: outstanding.map(toCheck),
          recommendations: recommendations.map(toCheck)
        }
      }
    },
    1
  )
}

export function checksRefusedAnswer(outstanding) {
  return [
    JSON.stringify({
      errors: outstanding.map(([code, member]) => ({
        status: '409',
        code,
        detail: `A made-up detail for ${member}`,
        meta: { member }
      }))
    }),
    { status: 409, headers: { 'content-type': jsonApiMediaType } }
  ]
}

export function publishedAnswer({ revision = 4, recommendations = [] } = {}) {
  return [
    JSON.stringify({
      data: {
        type: 'dataAssetChanges',
        id: '00000000-0000-4000-8000-000000001001',
        attributes: { changeTypeCode: 'PUBLISHED' }
      },
      meta: { returnedToDraft: false, recommendations }
    }),
    {
      status: 201,
      headers: {
        'content-type': jsonApiMediaType,
        etag: `"${revision}"`
      }
    }
  ]
}

function withPermissions(body, permissions) {
  body.data.id = identifier
  body.data.meta.permissions = { ...noPermissions, ...permissions }
  return body
}

export function draftDocument({
  permissions = {},
  attributes = {},
  relationships = {},
  assignments
} = {}) {
  const records = assignments ?? [
    {
      type: 'dataAssetGovernanceAssignments',
      id: '00000000-0000-4000-8000-000000000701',
      attributes: { effectiveFromDate: '2026-11-25', withdrawnFlag: false },
      relationships: {
        person: { data: { type: 'people', id: ids.steward } },
        governanceRole: {
          data: { type: 'dataAssetGovernanceRoles', id: 'DATA_STEWARD' }
        }
      }
    }
  ]

  return withPermissions(
    {
      data: {
        type: 'dataAssets',
        id: identifier,
        attributes: {
          titleName: 'Example Draft Movements',
          description: 'A made-up description',
          metadataDate: '2026-11-25',
          reviewFrequencyMonthQuantity: 12,
          ...attributes
        },
        relationships: {
          organisation: {
            data: {
              type: 'organisations',
              id: '00000000-0000-4000-8000-000000000001'
            }
          },
          publicationState: {
            data: { type: 'publicationStates', id: 'DRAFT' }
          },
          governanceAssignments: {
            data: records.map(({ type, id }) => ({ type, id }))
          },
          ...relationships
        },
        links: { self: dataAssetPath },
        meta: {
          systemCreatedDateTime: '2026-11-25T10:15:00.000Z',
          systemUpdatedDateTime: '2026-11-25T10:15:00.000Z',
          systemRevisionNumber: 1
        }
      },
      included: records
    },
    permissions
  )
}

export function completeDocument({
  state = 'PUBLISHED',
  permissions = {}
} = {}) {
  return withPermissions(
    dataAssetDocument({ canManage: true, state }),
    permissions
  )
}
