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

const noneYet = 'There are no related resources.'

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
