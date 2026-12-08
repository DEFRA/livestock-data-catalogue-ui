import { managePages } from '#/server/routes/manage/manage-pages.js'
import { sections } from '#/server/routes/manage/manage-sections.js'
import { jsonApiMediaType } from './catalogue-api.js'
import { dataAssetDocument, ids } from './data-asset-fixtures.js'

/**
 * Data assets as a manager reads them, and their publication checks, for the
 * overview, section summary and preview tests (UD17). Made-up data only.
 */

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

/**
 * Says the manage pages with these addresses are built, as a later pull request
 * will, so a test can see the links to them. Call the function it returns to
 * put them back. The routes are fixed when the server is made, so this changes
 * only whether a page links to them.
 * @param {...string} paths - addresses after the manage address, of a page or
 * a section summary
 * @returns {() => void}
 */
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

/**
 * Says the manage pages with these addresses are not built, which is how the
 * pages of a later pull request are, so a test can see what a page shows
 * until then. Call the function it returns to put them back.
 * @param {...string} paths - addresses after the manage address
 * @returns {() => void}
 */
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

/**
 * Every page the registry lists, and every section summary, built.
 * @returns {() => void} puts them back
 */
export function markEveryPageBuilt() {
  return markBuilt(...everyPage().map(({ path }) => path))
}

/**
 * Every question page the registry lists not built, so a summary has no link
 * to a question.
 * @returns {() => void} puts them back
 */
export function markNoQuestionPageBuilt() {
  return markNotBuilt(
    ...managePages
      .filter(({ pullRequest }) => pullRequest === 'U15')
      .map(({ path }) => path)
  )
}

/**
 * The API's answer to one data asset, with its revision.
 * @param {object} body
 * @param {number} [revision]
 * @returns {[string, object]}
 */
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

/**
 * The checks outstanding on a new draft, which has only a title, a description,
 * an owning organisation and the person who created it as its data steward.
 */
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

/**
 * The API's answer to the publication checks.
 * @param {[string, string][]} [outstanding] - the code and member of each
 * @param {[string, string][]} [recommendations]
 * @returns {[string, object]}
 */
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

/**
 * What the API answers when publishing is refused because checks are
 * outstanding: one error for each, with its member in `meta.member`.
 * @param {[string, string][]} outstanding - the code and member of each
 * @returns {[string, object]}
 */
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

/**
 * The API's answer to publishing: the change history entry, with a revision.
 * @param {object} [options]
 * @param {number} [options.revision]
 * @param {{ code: string, detail: string, member: string }[]} [options.recommendations]
 * @returns {[string, object]}
 */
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

/**
 * What the API gives a manager of a data asset, with the permissions given.
 * @param {object} body - a data asset document
 * @param {Partial<typeof noPermissions>} [permissions]
 */
function withPermissions(body, permissions) {
  body.data.id = identifier
  body.data.meta.permissions = { ...noPermissions, ...permissions }
  return body
}

/**
 * A data asset as it is just after it was created: a title, a description, its
 * owning organisation and the person who created it as its current data
 * steward, and nothing else. Its review frequency is 12 months.
 * @param {object} [options]
 * @param {Partial<typeof noPermissions>} [options.permissions]
 * @param {object} [options.attributes] - more attributes
 * @param {object} [options.relationships] - more relationships
 * @param {object[]} [options.assignments] - governance assignments instead of
 * the one for the data steward
 */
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

/**
 * A complete data asset in a publication state, as a manager reads it, with
 * every record the catalogue page asks to include. It is
 * `dataAssetDocument` from the data asset fixtures, with the manager's
 * permissions set.
 * @param {object} [options]
 * @param {string} [options.state] - PUBLISHED, DEPRECATED, DRAFT or RETIRED
 * @param {Partial<typeof noPermissions>} [options.permissions]
 */
export function completeDocument({
  state = 'PUBLISHED',
  permissions = {}
} = {}) {
  return withPermissions(
    dataAssetDocument({ canManage: true, state }),
    permissions
  )
}
