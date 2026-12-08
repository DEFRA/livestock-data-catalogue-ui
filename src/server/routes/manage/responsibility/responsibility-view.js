import {
  indexIncluded,
  relatedId,
  relatedResource
} from '#/server/common/helpers/catalogue-api/json-api.js'
import { publicationStates } from '#/server/common/helpers/data-assets/publication-state-tag.js'
import {
  isCurrentOn,
  todayInLondon
} from '#/server/common/helpers/london-date.js'
import { nameNotAvailable } from '../../data-assets/data-asset-people.js'
import { manageDataAssetAddress } from '../manage-paths.js'
import { warningFor } from '../sections/section-view.js'
import { cardsOf, previousRowsOf } from './responsibility-cards.js'
import { isOwnerToChange } from './responsibility-items.js'
import { collectResponsible, kinds } from './responsibility-records.js'
import { assignmentsMember, custodiansMember } from './responsibility-words.js'

/**
 * The summary of who is responsible (UI-PAGES.md section 5.6): the delivery
 * group, then a card each for the data owner, the data stewards and the data
 * custodians, with what the user may do to each, and, in a details component,
 * the assignments that have ended, haven't started or were withdrawn. A manager
 * who can't assign roles sees the same, with no actions, and is told to ask a
 * catalogue administrator.
 */

const askAdministrator =
  'Ask a catalogue administrator to change who is responsible for this data asset.'
const custodianRecommended =
  'A data custodian is recommended, but you can publish without one.'
const deliveryGroupPage = 'responsibility/delivery-group'
const none = 'None'

function deliveryGroupRow({ data, included, links, canChange }) {
  const group = relatedResource(data, 'deliveryGroup', included)
  const hasGroup = relatedId(data, 'deliveryGroup') !== null
  const name = group?.attributes?.name

  return {
    value: name ?? (hasGroup ? nameNotAvailable : none),
    changeHref: canChange ? links(deliveryGroupPage) : null
  }
}

/**
 * What the page says besides the cards: who to ask when the user can't change
 * who is responsible, and that a data custodian is recommended.
 */
function insetsOf({ state, canAssign, current }) {
  const isRetired = state === publicationStates.retired
  const isDeprecated = state === publicationStates.deprecated
  const hasCustodian = current.some(({ kind }) => kind === kinds.custodian)
  const insets = []

  if (!canAssign && !isRetired) {
    insets.push(askAdministrator)
  }
  if (!isDeprecated && !isRetired && !hasCustodian) {
    insets.push(custodianRecommended)
  }
  return insets
}

/**
 * What the warning on a published data asset is worked out from: the delivery
 * group isn't material, and an action that changes an assignment or a
 * custodian is (UD15).
 */
function warningRowsOf({ deliveryGroup, cards }) {
  const hasActions = (card) =>
    card.actions.length > 0 || card.rows.some((row) => row.actions.length > 0)
  const [owner, stewards, custodians] = cards

  return [
    { members: ['deliveryGroup'], changeHref: deliveryGroup.changeHref },
    {
      members: [assignmentsMember],
      isAction: hasActions(owner) || hasActions(stewards)
    },
    { members: [custodiansMember], isAction: hasActions(custodians) }
  ]
}

/**
 * @param {object} options
 * @param {import('../manage-sections.js').Section} options.section
 * @param {{ data: object, included?: object[] }} options.document - the data
 * asset the API sent, with its delivery group, assignments, people,
 * custodians and their organisations
 * @param {Map<string, string>} options.extra - the names of every organisation,
 * by ID, for the organisation of each person
 * @param {(path: string, params?: object) => string|null} options.links
 * @param {string|null} options.message
 * @param {string|null} [options.draftAgain]
 * @param {string} [options.today] - the date in London, for tests
 */
export function buildResponsibilityPage({
  section,
  document,
  extra: organisationNames,
  links,
  message,
  draftAgain,
  today = todayInLondon()
}) {
  const { data } = document
  const included = indexIncluded(document)
  const state = relatedId(data, 'publicationState')
  const title = data.attributes.titleName
  // A retired data asset can't change, and the API says who may change one
  const canChange =
    data.meta?.permissions?.canManage === true &&
    state !== publicationStates.retired
  const canAssign = canChange && data.meta?.permissions?.canAssignRoles === true
  const responsible = collectResponsible({ data, included, organisationNames })
  const current = responsible.filter(({ attributes }) =>
    isCurrentOn(attributes, today)
  )
  const hasOwnerToChange = responsible.some(({ roleCode, attributes }) =>
    isOwnerToChange(roleCode, attributes, today)
  )
  const cards = cardsOf({ current, hasOwnerToChange, links, canAssign })
  const deliveryGroup = deliveryGroupRow({ data, included, links, canChange })
  const previousRows = previousRowsOf(
    responsible.filter((record) => !current.includes(record)),
    { links, canAssign, today }
  )

  return {
    pageTitle: `${section.title}: ${title}`,
    message,
    draftAgain,
    backHref: manageDataAssetAddress(data.id),
    caption: title,
    heading: section.title,
    warning: warningFor(state, warningRowsOf({ deliveryGroup, cards })),
    deliveryGroup,
    cards,
    insets: insetsOf({ state, canAssign, current }),
    previousHaveActions: previousRows.some(({ actions }) => actions.length > 0),
    previousRows,
    returnHref: manageDataAssetAddress(data.id),
    returnText: `Return to ${title}`
  }
}
