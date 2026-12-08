import {
  indexIncluded,
  relatedId,
  relatedResources
} from '#/server/common/helpers/catalogue-api/json-api.js'
import { dataAssetPath } from '#/server/common/helpers/catalogue-api/path-patterns.js'
import { publicationChecksDocument } from '#/server/common/helpers/catalogue-api/response-schemas.js'
import { publicationStates } from '#/server/common/helpers/data-assets/publication-state-tag.js'
import { loadDataAssetLists } from '../../data-assets/data-asset-lists.js'
import { manageDataAssetAddress } from '../manage-paths.js'
import { warningFor } from '../sections/section-view.js'
import { cardOf } from './distribution-cards.js'
import { distributionsMember } from './distribution-words.js'

/**
 * The summary of a data asset's distributions (UI-PAGES.md section 5.7): a
 * card for each, an "Add a distribution" button, and the rules of a deprecated
 * data asset, which catalogue users can still see, so it can't have another
 * distribution and can't lose its only one (UQ13, BQ14). The wording is for the
 * designer (UQ8).
 */

const addPage = `${distributionsMember}/add`
const noneYet =
  'There are no distributions for this data asset. You need at least 1 to publish it.'
const noneRetired = 'There are no distributions for this data asset.'
const cannotAdd = 'You cannot add a distribution to a deprecated data asset.'
const cannotAddOrRemove =
  'You cannot add a distribution to a deprecated data asset, or remove its only distribution.'

/**
 * What the summary needs besides the data asset: the names of what a
 * distribution is described with, and which of its publication checks are
 * outstanding, which says what is missing (UD20).
 * @param {ReturnType<import('#/server/common/helpers/catalogue-api/client.js').createCatalogueApiClient>} client
 * @param {string} identifier - checked against its pattern by the route
 * @returns {Promise<{ lists: object, outstandingMembers: string[] }>}
 */
export async function loadDistributionExtras(client, identifier) {
  const [lists, { body: checks }] = await Promise.all([
    loadDataAssetLists(client),
    client.get(dataAssetPath(identifier, 'publication-checks'), {
      schema: publicationChecksDocument
    })
  ])

  return {
    lists,
    outstandingMembers: checks.data.attributes.outstandingChecks.map(
      ({ member }) => member
    )
  }
}

/** Why a deprecated data asset's distributions can't all be changed */
function deprecatedInset(distributionCount) {
  return distributionCount === 1 ? cannotAddOrRemove : cannotAdd
}

function emptyTextOf(state) {
  return state === publicationStates.retired ? noneRetired : noneYet
}

/**
 * @param {object} options
 * @param {import('../manage-sections.js').Section} options.section
 * @param {{ data: object, included?: object[] }} options.document - the data
 * asset the API sent, with its distributions and their data services
 * @param {Awaited<ReturnType<typeof loadDistributionExtras>>} options.extra
 * @param {(path: string, params?: object) => string|null} options.links
 * @param {string|null} options.message
 * @param {string|null} [options.draftAgain]
 */
export function buildDistributionsPage({
  section,
  document,
  extra,
  links,
  message,
  draftAgain
}) {
  const { data } = document
  const included = indexIncluded(document)
  const state = relatedId(data, 'publicationState')
  const title = data.attributes.titleName
  const distributions = relatedResources(data, distributionsMember, included)
  const isDeprecated = state === publicationStates.deprecated
  // A retired data asset can't change, and the API says who may change one
  const canChange =
    data.meta?.permissions?.canManage === true &&
    state !== publicationStates.retired
  // A deprecated data asset can't have another, and can't lose its only one
  const canAdd = canChange && !isDeprecated
  const canRemove = canChange && (!isDeprecated || distributions.length > 1)
  const cards = distributions.map((distribution) =>
    cardOf({
      distribution,
      included,
      lists: extra.lists,
      outstandingMembers: extra.outstandingMembers,
      canChange,
      canRemove,
      links
    })
  )
  const addHref = canAdd ? links(addPage) : null

  return {
    pageTitle: `${section.title}: ${title}`,
    message,
    draftAgain,
    backHref: manageDataAssetAddress(data.id),
    caption: title,
    heading: section.title,
    // Every change on this page is material (UD15): each answer, adding and
    // removing
    warning: warningFor(state, [
      ...cards.flatMap(({ rows }) => rows),
      {
        members: [distributionsMember],
        changeHref: null,
        isAction:
          addHref !== null || cards.some(({ actions }) => actions.length > 0)
      }
    ]),
    cards,
    emptyText: cards.length === 0 ? emptyTextOf(state) : null,
    addHref,
    inset: isDeprecated && canChange ? deprecatedInset(cards.length) : null,
    returnHref: manageDataAssetAddress(data.id),
    returnText: `Return to ${title}`
  }
}
