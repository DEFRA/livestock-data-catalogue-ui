import {
  indexIncluded,
  relatedResources
} from '#/server/common/helpers/catalogue-api/json-api.js'
import { manageDataAssetAddress } from '../manage-paths.js'
import { sections } from '../manage-sections.js'
import { actionsForChecks } from './publication-actions.js'

export const publishPath = 'publish'
const custodianRecommended = 'DATA_CUSTODIAN_RECOMMENDED'
const publishButtonId = 'publish-data-asset'
const custodianInset =
  'A data custodian is recommended. You can still publish without one.'
const conflictMessage =
  'Someone else changed this data asset after you opened this page'

export const checkInclude = [
  ...new Set(
    sections
      .filter(({ isBuilt }) => isBuilt)
      .flatMap(({ summary }) => summary.include?.split(',') ?? [])
  )
].join(',')

export const actionsInclude = 'distributions'

function distributionNamesOf(document, data) {
  return new Map(
    relatedResources(data, 'distributions', indexIncluded(document)).map(
      ({ id, attributes }) => [id, attributes?.name]
    )
  )
}

export function buildOutstandingPage({ document, checks, links }) {
  const { data } = document
  const title = data.attributes.titleName
  const { actions, unrecognised } = actionsForChecks({
    checks,
    links,
    distributionNames: distributionNamesOf(document, data),
    isFirstPublication: !data.attributes.acceptanceDate,
    canAssignRoles: data.meta?.permissions?.canAssignRoles === true
  })

  return {
    unrecognised,
    view: {
      pageTitle: `You cannot publish ${title} yet`,
      isReady: false,
      backHref: manageDataAssetAddress(data.id),
      heading: `You cannot publish ${title} yet`,
      actions,
      returnHref: manageDataAssetAddress(data.id),
      returnText: `Return to ${title}`
    }
  }
}

export function buildReadyPage({
  document,
  revision,
  cards,
  recommendations,
  hasConflict = false
}) {
  const { data } = document
  const title = data.attributes.titleName

  return {
    pageTitle: `Check before you publish ${title}`,
    isReady: true,
    backHref: manageDataAssetAddress(data.id),
    heading: `Check before you publish ${title}`,
    cards,
    recommendation: recommendations.some(
      ({ code }) => code === custodianRecommended
    )
      ? custodianInset
      : null,
    revision,
    formAction: manageDataAssetAddress(data.id, publishPath),
    publishButtonId,
    hasErrors: hasConflict,
    errorSummary: hasConflict
      ? [{ text: conflictMessage, href: `#${publishButtonId}` }]
      : []
  }
}
