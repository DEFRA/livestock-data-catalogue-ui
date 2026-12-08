import {
  indexIncluded,
  relatedId,
  relatedResource,
  relatedResources
} from '#/server/common/helpers/catalogue-api/json-api.js'
import { isCurrentOn } from '#/server/common/helpers/london-date.js'
import { cardOf as distributionCardOf } from '../distributions/distribution-cards.js'
import { distributionsMember } from '../distributions/distribution-words.js'
import { sections } from '../manage-sections.js'
import { returnToPublish } from '../questions/question-address.js'
import { collectResponsible } from '../responsibility/responsibility-records.js'
import { roleCodes } from '../responsibility/responsibility-words.js'
import {
  relationshipsOf,
  targetOf
} from '../related-resources/related-target.js'
import {
  createRowBuilder,
  nameOfCode,
  shownRow
} from '../sections/answer-rows.js'

/**
 * The cards of "Check before you publish" (UI-PAGES.md section 5.10): a card for
 * each section, with the rows of its summary (section 5.4) and a Change link on
 * each row that returns to the check after saving (`?return=publish`, section
 * 1). The sections whose summaries are cards or lists of their own (who is
 * responsible, distributions and related resources) have rows made for this
 * page, and a link to their own summary where the people, distributions or
 * resources are changed.
 */

const returnQuery = `return=${returnToPublish}`
const deliveryGroupPage = 'responsibility/delivery-group'
const responsibilitySection = 'responsibility'
const distributionsSection = 'distributions'
const relatedSection = 'related-resources'
const noDeliveryGroup = 'None'

/** A link to a question that comes back to the check when it is saved */
function withReturn(href) {
  return href === null ? null : `${href}?${returnQuery}`
}

/**
 * The card's link to the section's own page, where more can be changed. Only a
 * section that is built has a card, so its page is built too.
 */
function sectionAction(section, links) {
  return [{ text: 'Change', href: links(section.path) }]
}

function peopleRow(key, people) {
  return people.length === 0
    ? shownRow(key, undefined)
    : { key, members: [], changeHref: null, kind: 'people', people }
}

function responsibilityRows({
  data,
  included,
  organisationNames,
  answerRow,
  today
}) {
  const current = collectResponsible({
    data,
    included,
    organisationNames
  }).filter(({ attributes }) => isCurrentOn(attributes, today))
  const contactsOf = (code) =>
    current.filter(({ roleCode }) => roleCode === code)
  const deliveryGroup = relatedResource(data, 'deliveryGroup', included)

  return [
    answerRow({
      key: 'Delivery group',
      value: deliveryGroup?.attributes?.name ?? noDeliveryGroup,
      question: deliveryGroupPage,
      hiddenText: 'delivery group',
      members: ['deliveryGroup']
    }),
    peopleRow(
      'Data owner',
      contactsOf(roleCodes.owner).map(({ contact }) => contact)
    ),
    peopleRow(
      'Data stewards',
      contactsOf(roleCodes.steward).map(({ contact }) => contact)
    ),
    shownRow(
      'Data custodians',
      contactsOf(roleCodes.custodian).map(({ name }) => ({ text: name }))
    )
  ]
}

function relatedRows({ data, included, names }) {
  return relationshipsOf(data, included).map((relationship) => {
    const { label, href } = targetOf(relationship, included)
    const key = nameOfCode(
      names.relationshipTypes,
      relatedId(relationship, 'relationshipType')
    )
    const row = shownRow(key, label)

    return href ? { ...row, kind: 'link', href, text: label } : row
  })
}

function distributionCards({ data, included, lists, links, section }) {
  return relatedResources(data, distributionsMember, included).map(
    (distribution) => {
      const card = distributionCardOf({
        distribution,
        lists,
        included,
        outstandingMembers: [],
        canChange: true,
        canRemove: false,
        links: (path, params) => withReturn(links(path, params))
      })

      return {
        title: `Distribution: ${card.title}`,
        rows: card.rows,
        actions: sectionAction(section, links)
      }
    }
  )
}

/** How the rows of a section are made, when its summary has none of its own */
const rowBuilders = new Map([
  [responsibilitySection, responsibilityRows],
  [relatedSection, relatedRows]
])

function cardsOfSection(section, context) {
  if (section.path === distributionsSection) {
    return distributionCards({ ...context, section })
  }

  const { links } = context
  const answerRow = createRowBuilder({
    canChange: true,
    linkTo: (path) => withReturn(links(path))
  })
  const buildRows = rowBuilders.get(section.path) ?? section.summary.rows

  return [
    {
      title: section.title,
      rows: buildRows({ ...context, answerRow }),
      actions: sectionAction(section, links)
    }
  ]
}

/**
 * @param {object} options
 * @param {{ data: object, included?: object[] }} options.document - the data
 * asset the API sent, with everything the sections' summaries include
 * @param {Record<string, Map<string, string>>} options.names - the reference
 * lists the sections' rows name codes from
 * @param {Map<string, string>} options.organisationNames - by ID
 * @param {Record<string, Map<string, object>>} options.lists - the lists a
 * distribution is described with
 * @param {(path: string, params?: object) => string|null} options.links - from
 * `linksFor`
 * @param {string} options.today - the date in London
 * @returns {{ title: string, rows: object[], actions: object[] }[]} a card for
 * each section that has something to show, in the order of the task list
 */
export function buildCheckCards({
  document,
  names,
  organisationNames,
  lists,
  links,
  today
}) {
  const context = {
    data: document.data,
    included: indexIncluded(document),
    names,
    organisationNames,
    lists,
    links,
    today
  }

  return sections
    .filter(({ isBuilt }) => isBuilt)
    .flatMap((section) => cardsOfSection(section, context))
    .filter(({ rows }) => rows.length > 0)
}
