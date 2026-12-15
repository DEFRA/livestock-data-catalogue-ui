import { uuidPattern } from '#/server/common/helpers/catalogue-api/path-patterns.js'

const distributionsMember = 'distributions'
const distributionNameFallback = 'this distribution'
const distributionIdParameter = 'distributionId'
const attributeOutstanding = 'ATTRIBUTE_OUTSTANDING'
const datesConflict = 'DATES_CONFLICT'
const distributionAttributeOutstanding = 'DISTRIBUTION_ATTRIBUTE_OUTSTANDING'
const responsibilityPath = 'responsibility'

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
    code: datesConflict,
    member: 'nextReviewDate',
    text: 'correct the next review date, which is before the last review',
    path: 'review/record'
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

function isDistributionAction({ path }) {
  return typeof path === 'string' && path.includes('{')
}

function readMember(member) {
  const [first, id, last, ...rest] = member.split('/')
  if (first !== distributionsMember || id === undefined) {
    return { member }
  }

  const isDistributionMember =
    uuidPattern.test(id) && last !== undefined && rest.length === 0
  return isDistributionMember ? { member: last, distributionId: id } : null
}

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
  const href = links(resolve(action.path, context), params)

  return { text: resolve(action.text, context), href }
}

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
