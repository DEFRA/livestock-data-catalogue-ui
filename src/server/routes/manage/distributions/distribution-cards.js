import {
  relatedId,
  relatedResource
} from '#/server/common/helpers/catalogue-api/json-api.js'
import { isHttpsAddress } from '#/server/common/helpers/format-values.js'
import { nameNotAvailable } from '../../data-assets/data-asset-people.js'
import { formatText } from '../../data-assets/data-asset-distributions.js'
import { createRowBuilder } from '../sections/answer-rows.js'
import { bytesText } from '../questions/fields/bytes-field.js'
import {
  distributionsMember,
  eventStreamCode,
  pageOf
} from './distribution-words.js'

/**
 * The cards of the distributions summary (UI-PAGES.md section 5.7): a card for
 * each distribution, titled with its name, with a row for each answer in the
 * check answers style, a "Change" link on each row for a user who can change the
 * data asset, and a link to its question for a required answer not given yet
 * (UI-PAGES.md section 5.4). "Remove" is on the card.
 */

const members = [distributionsMember]

function listName(list, code) {
  return code === null ? undefined : (list.get(code)?.name ?? nameNotAvailable)
}

function formatName(list, code) {
  return code === null
    ? undefined
    : (formatText(list.get(code)) ?? nameNotAvailable)
}

function licenceName(list, code) {
  if (code === null) {
    return undefined
  }

  const licence = list.get(code)
  return licence
    ? [licence.name, licence.versionNumber].filter(Boolean).join(' ')
    : nameNotAvailable
}

/** Only an `https` address becomes a link (UD19); any other is shown as text */
function withLink(row, address) {
  return isHttpsAddress(address) && row.kind === 'text'
    ? { ...row, kind: 'link', href: address }
    : row
}

/**
 * The answers S26 needs (UI-PAGES.md section 3.3), each with the words of the
 * link to its question while it is missing.
 */
const requiredAnswers = [
  {
    key: 'Type',
    slug: 'type',
    relationship: 'distributionType',
    list: 'distributionTypes',
    describe: listName,
    missing: (name) => `Say what type of distribution ${name} is`
  },
  {
    key: 'Access method',
    slug: 'access-method',
    relationship: 'accessMethod',
    list: 'accessMethods',
    describe: listName,
    missing: (name) => `Say how ${name} is accessed`
  },
  {
    key: 'Format',
    slug: 'format',
    relationship: 'distributionFormat',
    list: 'distributionFormats',
    describe: formatName,
    missing: (name) => `Give the distribution ${name} a format`
  },
  {
    key: 'Authentication',
    slug: 'authentication',
    relationship: 'authenticationMethod',
    list: 'authenticationMethods',
    describe: listName,
    missing: (name) => `Say what authentication ${name} needs`
  },
  {
    key: 'Licence',
    slug: 'licence',
    relationship: 'licence',
    list: 'licences',
    describe: licenceName,
    missing: (name) => `Give the distribution ${name} a licence`
  }
]

/**
 * The rows of one distribution's card, in the order the questions are asked.
 * @param {object} details
 * @param {object} details.distribution - as the API sent it
 * @param {string} details.name
 * @param {Record<string, Map<string, object>>} details.lists - the reference
 * lists by name
 * @param {Map<string, object>} details.included
 * @param {ReturnType<typeof createRowBuilder>} details.answerRow
 */
function rowsOf({ distribution, name, lists, included, answerRow }) {
  const { attributes = {} } = distribution
  const isEventStream =
    relatedId(distribution, 'distributionType') === eventStreamCode
  const dataService = relatedResource(distribution, 'dataService', included)
  const size = attributes.byteSizeQuantity
  const row = (key, value, slug, extra = {}) =>
    answerRow({
      key,
      value,
      question: pageOf(slug),
      // The card's title, which the summary card adds in brackets after it,
      // names the distribution
      hiddenText: key.toLowerCase(),
      members,
      ...extra
    })
  const address = (key, value, slug) => withLink(row(key, value, slug), value)

  return [
    row('Name', name, 'name'),
    row('Description', attributes.description, 'name'),
    ...requiredAnswers.map(
      ({ key, slug, relationship, list, describe, missing }) =>
        row(
          key,
          describe(lists[list], relatedId(distribution, relationship)),
          slug,
          { isRequired: true, missingText: missing(name) }
        )
    ),
    address('Access address', attributes.accessReference, 'addresses'),
    address('Download address', attributes.downloadReference, 'addresses'),
    // Only an event stream has a broker and a topic (S18). A broker is never a
    // link: it isn't a web address
    ...(isEventStream
      ? [
          row('Broker address', attributes.brokerReference, 'addresses'),
          row('Topic', attributes.topicName, 'addresses')
        ]
      : []),
    row('Data service', dataService?.attributes?.titleName, 'data-service'),
    row('Version', attributes.versionNumber, 'version-and-size'),
    row(
      'Size',
      Number.isInteger(size) ? bytesText(size) : undefined,
      'version-and-size'
    )
  ]
}

/**
 * A card for one distribution.
 * @param {object} details
 * @param {object} details.distribution - as the API sent it
 * @param {Record<string, Map<string, object>>} details.lists
 * @param {Map<string, object>} details.included
 * @param {string[]} details.outstandingMembers - the members of the
 * publication checks that are outstanding
 * @param {boolean} details.canChange - whether the user may change the data
 * asset's distributions: it isn't retired and they manage it
 * @param {boolean} details.canRemove - whether this distribution may be removed
 * @param {(path: string, params?: object) => string|null} details.links
 */
export function cardOf({
  distribution,
  lists,
  included,
  outstandingMembers,
  canChange,
  canRemove,
  links
}) {
  const { id } = distribution
  const name = distribution.attributes?.name ?? 'This distribution'
  const params = { distributionId: id }
  const answerRow = createRowBuilder({
    canChange,
    linkTo: (path) => links(path, params)
  })
  const removeHref = canRemove ? links(pageOf('remove'), params) : null

  return {
    title: name,
    // Something S26 needs is missing (a check is outstanding for it)
    isIncomplete: outstandingMembers.some((member) =>
      member.startsWith(`${distributionsMember}/${id}/`)
    ),
    rows: rowsOf({ distribution, name, lists, included, answerRow }),
    actions: removeHref
      ? [
          {
            text: 'Remove',
            href: removeHref,
            visuallyHiddenText: 'distribution'
          }
        ]
      : []
  }
}
