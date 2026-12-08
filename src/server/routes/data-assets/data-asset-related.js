import {
  relatedId,
  relatedResource,
  relatedResources
} from '#/server/common/helpers/catalogue-api/json-api.js'
import { dataAssetIdentifierPattern } from '#/server/common/helpers/catalogue-api/path-patterns.js'
import { dataAssetHref } from '#/server/common/helpers/data-assets/summaries.js'
import { isHttpsAddress } from '#/server/common/helpers/format-values.js'

/**
 * Related data assets and resources on the data asset page (UI-PAGES.md
 * section 4.3). Only published and deprecated data assets show, even when the
 * API returns more to a manager, and an address outside the catalogue shows
 * only when it is `https` (UD19, BQ20).
 */

// What a catalogue user can see: published and deprecated data assets
const visibleStates = new Set(['PUBLISHED', 'DEPRECATED'])
const replacedBy = 'REPLACED_BY'

/**
 * Whether a data asset's state lets catalogue users see it.
 * @param {string|null} state - a publication state code
 */
export function isVisibleState(state) {
  return visibleStates.has(state)
}

/**
 * A link to a target data asset, if it is included with its title and is
 * published or deprecated. A manager's answer gives a target they can't see
 * as its identifier only, and drafts and retired ones with their state.
 */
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

/**
 * The related links, grouped by how the data asset relates to them, in the
 * order of the relationship types list.
 * @returns {{ heading: string, links: { href: string, title: string }[] }[]}
 */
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

/**
 * The data asset that replaces this one, if it is visible. Without one, the
 * page says the data asset is being replaced and links nowhere.
 * @returns {{ href: string, title: string }|null}
 */
export function findReplacement(context) {
  const found = relationshipsWithLinks(context).find(
    ({ typeCode, link }) => typeCode === replacedBy && link !== null
  )
  return found ? found.link : null
}
