import {
  relatedId,
  relatedResource,
  relatedResources
} from '#/server/common/helpers/catalogue-api/json-api.js'
import { dataAssetIdentifierPattern } from '#/server/common/helpers/catalogue-api/path-patterns.js'
import { dataAssetHref } from '#/server/common/helpers/data-assets/summaries.js'
import { isHttpsAddress } from '#/server/common/helpers/format-values.js'

const visibleStates = new Set(['PUBLISHED', 'DEPRECATED'])
const replacedBy = 'REPLACED_BY'

export function isVisibleState(state) {
  return visibleStates.has(state)
}

function dataAssetLink(relationship, included) {
  const target = relatedResource(relationship, 'target', included)
  const title = target?.attributes?.titleName

  return typeof title === 'string' &&
    dataAssetIdentifierPattern.test(target.id) &&
    isVisibleState(relatedId(target, 'publicationState'))
    ? { href: dataAssetHref(target.id), title }
    : null
}

function externalLink(relationship) {
  const { targetResourceIdentifier: address, description } =
    relationship.attributes ?? {}

  return isHttpsAddress(address)
    ? {
        href: address,
        title:
          typeof description === 'string' && description ? description : address
      }
    : null
}

function linkFor(relationship, included) {
  const address = relationship.attributes?.targetResourceIdentifier
  return dataAssetIdentifierPattern.test(address)
    ? dataAssetLink(relationship, included)
    : externalLink(relationship)
}

function relationshipsWithLinks({ data, included }) {
  return relatedResources(data, 'dataAssetRelationships', included).map(
    (relationship) => ({
      typeCode: relatedId(relationship, 'relationshipType'),
      link: linkFor(relationship, included)
    })
  )
}

export function buildRelatedGroups(context) {
  const relationships = relationshipsWithLinks(context)

  return [...context.lists.relationshipTypes]
    .map(([typeCode, { name }]) => ({
      heading: name,
      links: relationships
        .filter(
          ({ typeCode: code, link }) => code === typeCode && link !== null
        )
        .map(({ link }) => link)
    }))
    .filter(({ links }) => links.length > 0)
}

export function findReplacement(context) {
  const found = relationshipsWithLinks(context).find(
    ({ typeCode, link }) => typeCode === replacedBy && link !== null
  )
  return found ? found.link : null
}
