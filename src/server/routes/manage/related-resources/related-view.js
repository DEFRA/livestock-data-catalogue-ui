import {
  indexIncluded,
  relatedId
} from '#/server/common/helpers/catalogue-api/json-api.js'
import { uuidPattern } from '#/server/common/helpers/catalogue-api/path-patterns.js'
import { publicationStates } from '#/server/common/helpers/data-assets/publication-state-tag.js'
import { manageDataAssetAddress } from '../manage-paths.js'
import { notProvided, nameOfCode } from '../sections/answer-rows.js'
import { relationshipsOf, targetOf } from './related-target.js'
import { addPage, removePage, removeParameter } from './related-words.js'

/**
 * The summary of a data asset's related resources (UI-PAGES.md section 5.9):
 * each under how it is related to this data asset, with a "Remove" link that
 * names it, and an "Add a related resource" button. A data asset the user can't
 * see is shown by its identifier only, as the API gives it. The wording is for
 * the designer (UQ8).
 *
 * Related resources are not material changes, so a published data asset has no
 * warning here.
 */

const noneYet = 'There are no related resources.'

/** A relationship's own ID goes into an address only when it is a UUID */
function removeHrefOf(relationship, links) {
  return uuidPattern.test(relationship.id)
    ? links(removePage, { [removeParameter]: relationship.id })
    : null
}

function rowOf(relationship, { included, canChange, links }) {
  const { label, href } = targetOf(relationship, included)
  const description = relationship.attributes?.description

  return {
    label,
    href,
    description:
      typeof description === 'string' && description !== ''
        ? description
        : notProvided,
    removeHref: canChange ? removeHrefOf(relationship, links) : null
  }
}

/**
 * The relationships grouped by how they relate, in the order of the
 * relationship types list, then any type the list does not have.
 */
function groupsOf(relationships, { names, ...context }) {
  const order = [...names.relationshipTypes.keys()]
  const known = new Set(order)
  const codes = [
    ...order,
    ...relationships
      .map((relationship) => relatedId(relationship, 'relationshipType'))
      .filter((code) => !known.has(code))
  ]

  return [...new Set(codes)]
    .map((code) => ({
      heading: nameOfCode(names.relationshipTypes, code),
      rows: relationships
        .filter(
          (relationship) => relatedId(relationship, 'relationshipType') === code
        )
        .map((relationship) => rowOf(relationship, context))
    }))
    .filter(({ rows }) => rows.length > 0)
}

/**
 * @param {object} options
 * @param {import('../manage-sections.js').Section} options.section
 * @param {{ data: object, included?: object[] }} options.document - the data
 * asset the API sent, with its relationships and their targets
 * @param {Record<string, Map<string, string>>} options.names - the relationship
 * types' names
 * @param {(path: string, params?: object) => string|null} options.links
 * @param {string|null} options.message
 * @param {string|null} [options.draftAgain]
 */
export function buildRelatedResourcesPage({
  section,
  document,
  names,
  links,
  message,
  draftAgain
}) {
  const { data } = document
  const included = indexIncluded(document)
  const state = relatedId(data, 'publicationState')
  const title = data.attributes.titleName
  // A retired data asset can't change, and the API says who may change one
  const canChange =
    data.meta?.permissions?.canManage === true &&
    state !== publicationStates.retired
  const groups = groupsOf(relationshipsOf(data, included), {
    names,
    included,
    canChange,
    links
  })

  return {
    pageTitle: `${section.title}: ${title}`,
    message,
    draftAgain,
    backHref: manageDataAssetAddress(data.id),
    caption: title,
    heading: section.title,
    groups,
    emptyText: groups.length === 0 ? noneYet : null,
    addHref: canChange ? links(addPage) : null,
    returnHref: manageDataAssetAddress(data.id),
    returnText: `Return to ${title}`
  }
}
