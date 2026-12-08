import { uuidPattern } from '#/server/common/helpers/catalogue-api/path-patterns.js'

/**
 * Publication checks as actions (UI-PAGES.md section 3.3): each outstanding
 * check becomes a sentence that finishes "You need to:", linking to the page
 * that fixes it. The check's `member` says what fixes it, and for a
 * distribution it is `distributions/<id>/<member>`, so the UI takes the ID for
 * the link. A check the UI doesn't know shows as its `detail` text with no
 * link, and the caller logs it, so a new backend check never hides.
 *
 * A link to a page that isn't built is left out (see manage-pages.js), and an
 * entry can say which built page to use instead (`fallbackPath`).
 */

const distributionsMember = 'distributions'
const distributionNameFallback = 'this distribution'
const distributionIdParameter = 'distributionId'
const attributeOutstanding = 'ATTRIBUTE_OUTSTANDING'
const datesConflict = 'DATES_CONFLICT'
const distributionAttributeOutstanding = 'DISTRIBUTION_ATTRIBUTE_OUTSTANDING'
const responsibilityPath = 'responsibility'

/**
 * @typedef {object} ActionContext
 * @property {string} name - the distribution's name, for a distribution's check
 * @property {boolean} isFirstPublication - the data asset has never been
 * published, so today would become its Acceptance Date
 * @property {boolean} canAssignRoles - the user may add data owners and data
 * stewards
 */

/**
 * @typedef {object} CheckAction
 * @property {string} code - the check's code
 * @property {string} [member] - the member that fixes it, when the table
 * needs to tell checks with the same code apart. An entry with no member
 * matches any member of its code
 * @property {string|((context: ActionContext) => string)} text
 * @property {string|((context: ActionContext) => string)} path - after the
 * manage address, with `{distributionId}` for a distribution's ID
 * @property {string} [fallbackPath] - a built page to link to while `path` isn't
 */

/** @type {CheckAction[]} */
const checkActions = [
  {
    code: attributeOutstanding,
    member: 'dataAssetType',
    text: 'say what type of data it is',
    path: 'about/type'
  },
  {
    code: attributeOutstanding,
    member: 'domain',
    text: 'choose its livestock domain',
    path: 'about/domain'
  },
  {
    code: attributeOutstanding,
    member: 'metadataDate',
    text: 'save the title again to date this entry',
    path: 'about/title'
  },
  {
    code: 'CATEGORY_REQUIRED',
    text: 'add at least one category',
    path: 'classification/categories'
  },
  {
    code: 'KEYWORD_REQUIRED',
    text: 'add at least one keyword',
    path: 'classification/keywords'
  },
  {
    code: 'JURISDICTION_REQUIRED',
    text: 'say where the data asset applies',
    path: 'classification/jurisdictions'
  },
  {
    code: attributeOutstanding,
    member: 'lifecycleState',
    text: 'say what stage the data asset is at',
    path: 'status/lifecycle'
  },
  {
    code: attributeOutstanding,
    member: 'updateFrequency',
    text: 'say how often the data is updated',
    path: 'status/update-frequency'
  },
  {
    code: attributeOutstanding,
    member: 'accessRightsDescription',
    text: 'say who can access and use the data',
    path: 'access-and-provenance/access-rights'
  },
  {
    code: attributeOutstanding,
    member: 'provenanceDescription',
    text: 'say where the data comes from',
    path: 'access-and-provenance/provenance'
  },
  {
    code: attributeOutstanding,
    member: 'creator',
    text: 'say who created the data',
    path: 'access-and-provenance/creator'
  },
  {
    code: attributeOutstanding,
    member: 'creationDate',
    text: 'give the date the data asset was created',
    path: 'dates/created'
  },
  {
    code: attributeOutstanding,
    member: 'modificationDate',
    text: 'give the date the data was last changed',
    path: 'dates/last-changed'
  },
  {
    code: attributeOutstanding,
    member: 'validFromDate',
    text: 'give the date the data asset is valid from',
    path: 'dates/valid'
  },
  {
    // Before the first publication, today would become the Acceptance Date, so
    // it is the Creation Date that is after it
    code: datesConflict,
    member: 'acceptanceDate',
    text: ({ isFirstPublication }) =>
      isFirstPublication
        ? 'correct the date the data asset was created, which is after today'
        : 'correct the date the data asset was created, which is after the date it was accepted',
    path: 'dates/created'
  },
  {
    code: datesConflict,
    member: 'modificationDate',
    text: 'correct the date the data was last changed, which is before the date it was created',
    path: 'dates/last-changed'
  },
  {
    code: datesConflict,
    member: 'validToDate',
    text: 'correct the date the data asset is valid to, which is before the date it is valid from',
    path: 'dates/valid'
  },
  {
    code: datesConflict,
    member: 'coverageEndDate',
    text: 'correct the period the data covers, which ends before it starts',
    path: 'dates/coverage'
  },
  {
    // Recording a review is built later: until then, the Review summary
    code: datesConflict,
    member: 'nextReviewDate',
    text: 'correct the next review date, which is before the last review',
    path: 'review/record',
    fallbackPath: 'review'
  },
  {
    code: 'DATA_OWNER_REQUIRED',
    text: ({ canAssignRoles }) =>
      canAssignRoles
        ? 'add a data owner'
        : 'ask a catalogue administrator to add a data owner',
    path: ({ canAssignRoles }) =>
      canAssignRoles ? 'responsibility/data-owner/add' : responsibilityPath
  },
  {
    code: 'DATA_STEWARD_REQUIRED',
    text: ({ canAssignRoles }) =>
      canAssignRoles
        ? 'add a data steward'
        : 'ask a catalogue administrator to add a data steward',
    path: ({ canAssignRoles }) =>
      canAssignRoles ? 'responsibility/data-steward/add' : responsibilityPath
  },
  {
    code: 'DISTRIBUTION_REQUIRED',
    text: 'add at least one distribution',
    path: 'distributions/add'
  },
  {
    code: distributionAttributeOutstanding,
    member: 'distributionType',
    text: ({ name }) => `say what type of distribution ${name} is`,
    path: 'distributions/{distributionId}/type'
  },
  {
    code: distributionAttributeOutstanding,
    member: 'accessMethod',
    text: ({ name }) => `say how ${name} is accessed`,
    path: 'distributions/{distributionId}/access-method'
  },
  {
    code: distributionAttributeOutstanding,
    member: 'authenticationMethod',
    text: ({ name }) => `say what authentication ${name} needs`,
    path: 'distributions/{distributionId}/authentication'
  },
  {
    code: 'DISTRIBUTION_FORMAT_REQUIRED',
    text: ({ name }) => `give the distribution ${name} a format`,
    path: 'distributions/{distributionId}/format'
  },
  {
    code: 'DISTRIBUTION_LICENCE_REQUIRED',
    text: ({ name }) => `give the distribution ${name} a licence`,
    path: 'distributions/{distributionId}/licence'
  },
  {
    code: 'DISTRIBUTION_REFERENCE_INVALID',
    text: ({ name }) => `correct the addresses of ${name}`,
    path: 'distributions/{distributionId}/addresses'
  },
  {
    code: 'INFORMATION_ASSET_REQUIRED',
    text: 'choose the information asset that governs this data asset',
    path: 'information-asset/choose'
  }
]

/** Whether an entry is for a check of one of the data asset's distributions */
function isDistributionAction({ path }) {
  return typeof path === 'string' && path.includes('{')
}

/**
 * What a check's member says: the member that fixes it, and for a distribution
 * the distribution's ID. A member in a shape the UI doesn't know, or with an ID
 * that isn't a UUID, is `null`, so nothing is built from it.
 * @param {string} member
 * @returns {{ member: string, distributionId?: string }|null}
 */
function readMember(member) {
  const [first, id, last, ...rest] = member.split('/')
  if (first !== distributionsMember || id === undefined) {
    return { member }
  }

  const isDistributionMember =
    uuidPattern.test(id) && last !== undefined && rest.length === 0
  return isDistributionMember ? { member: last, distributionId: id } : null
}

/**
 * The entry for a check: the one for its member, or else the one that takes any
 * member of its code. A distribution's check has the ID of a distribution in
 * its member, and no other check does.
 */
function findAction(code, { member, distributionId }) {
  const sameKind = checkActions.filter(
    (action) =>
      action.code === code &&
      isDistributionAction(action) === (distributionId !== undefined)
  )

  return (
    sameKind.find((action) => action.member === member) ??
    sameKind.find((action) => action.member === undefined)
  )
}

function resolve(value, context) {
  return typeof value === 'function' ? value(context) : value
}

function actionOf(action, parts, { links, context }) {
  const params =
    parts.distributionId === undefined
      ? undefined
      : { [distributionIdParameter]: parts.distributionId }
  const href =
    links(resolve(action.path, context), params) ??
    (action.fallbackPath ? links(action.fallbackPath) : null)

  return { text: resolve(action.text, context), href }
}

/**
 * @param {object} options
 * @param {{ code: string, detail: string, member: string }[]} options.checks -
 * the outstanding checks, as the API sent them
 * @param {(path: string, params?: object) => string|null} options.links - from
 * `linksFor`: the address of a manage page, or null when it isn't built
 * @param {Map<string, string>} options.distributionNames - the names of the
 * data asset's distributions, by ID
 * @param {boolean} options.isFirstPublication
 * @param {boolean} options.canAssignRoles
 * @returns {{
 *   actions: { text: string, href: string|null }[],
 *   unrecognised: { code: string, member: string }[]
 * }} an action for every check, in the API's order, and the checks the UI
 * doesn't know, which show as their `detail` with no link
 */
export function actionsForChecks({
  checks,
  links,
  distributionNames,
  isFirstPublication,
  canAssignRoles
}) {
  const actions = []
  const unrecognised = []

  for (const check of checks) {
    const parts = readMember(check.member)
    const action = parts ? findAction(check.code, parts) : undefined

    if (parts && action) {
      const context = {
        name:
          distributionNames.get(parts.distributionId) ??
          distributionNameFallback,
        isFirstPublication,
        canAssignRoles
      }
      actions.push(actionOf(action, parts, { links, context }))
    } else {
      unrecognised.push({ code: check.code, member: check.member })
      actions.push({ text: check.detail, href: null })
    }
  }

  return { actions, unrecognised }
}
