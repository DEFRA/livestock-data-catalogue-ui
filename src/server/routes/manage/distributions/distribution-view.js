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

const addPage = `${distributionsMember}/add`
const noneYet =
  'There are no distributions for this data asset. You need at least 1 to publish it.'
const noneRetired = 'There are no distributions for this data asset.'
const cannotAdd = 'You cannot add a distribution to a deprecated data asset.'
const cannotAddOrRemove =
  'You cannot add a distribution to a deprecated data asset, or remove its only distribution.'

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

function deprecatedInset(distributionCount) {
  return distributionCount === 1 ? cannotAddOrRemove : cannotAdd
}

function emptyTextOf(state) {
  return state === publicationStates.retired ? noneRetired : noneYet
}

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
  const canChange =
    data.meta?.permissions?.canManage === true &&
    state !== publicationStates.retired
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
