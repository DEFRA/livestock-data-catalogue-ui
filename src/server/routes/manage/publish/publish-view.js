import {
  indexIncluded,
  relatedResources
} from '#/server/common/helpers/catalogue-api/json-api.js'
import { manageDataAssetAddress } from '../manage-paths.js'
import { sections } from '../manage-sections.js'
import { actionsForChecks } from './publication-actions.js'

/**
 * What "Check before you publish" shows (UI-PAGES.md section 5.10): either
 * "You cannot publish [title] yet", with every outstanding check as an action,
 * or a card for each section and the button to publish. Both go back to the
 * overview.
 */

export const publishPath = 'publish'
const custodianRecommended = 'DATA_CUSTODIAN_RECOMMENDED'
const publishButtonId = 'publish-data-asset'
const custodianInset =
  'A data custodian is recommended. You can still publish without one.'
const conflictMessage =
  'Someone else changed this data asset after you opened this page'

/**
 * What the check reads about each section, so one read of the data asset can
 * give every card its rows: everything the sections' summaries include, each
 * once.
 */
export const checkInclude = [
  ...new Set(
    sections
      .filter(({ isBuilt }) => isBuilt)
      .flatMap(({ summary }) => summary.include?.split(',') ?? [])
  )
].join(',')

/** Only the distributions' names are needed to word the actions */
export const actionsInclude = 'distributions'

function distributionNamesOf(document, data) {
  return new Map(
    relatedResources(data, 'distributions', indexIncluded(document)).map(
      ({ id, attributes }) => [id, attributes?.name]
    )
  )
}

/**
 * "You cannot publish [title] yet": every outstanding check as an action.
 * @param {object} options
 * @param {{ data: object, included?: object[] }} options.document - the data
 * asset, with its distributions included
 * @param {{ code: string, detail: string, member: string }[]} options.checks
 * @param {(path: string, params?: object) => string|null} options.links
 * @returns {{ view: object, unrecognised: { code: string, member: string }[] }}
 */
export function buildOutstandingPage({ document, checks, links }) {
  const { data } = document
  const title = data.attributes.titleName
  const { actions, unrecognised } = actionsForChecks({
    checks,
    links,
    distributionNames: distributionNamesOf(document, data),
    // Today would become the Acceptance Date until it has been published once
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

/**
 * "Check before you publish [title]": what catalogue users will see, and the
 * button.
 * @param {object} options
 * @param {{ data: object }} options.document - the data asset
 * @param {number} options.revision - the revision the cards were read at, which
 * the publication is checked against
 * @param {object[]} options.cards - from `buildCheckCards`
 * @param {{ code: string }[]} options.recommendations
 * @param {boolean} [options.hasConflict] - someone else changed the data asset
 * after the page was opened (412)
 * @returns {object}
 */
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
