import {
  relatedResource,
  relatedResources
} from '#/server/common/helpers/catalogue-api/json-api.js'
import { dataAssetIdentifierPattern } from '#/server/common/helpers/catalogue-api/path-patterns.js'
import { isHttpsAddress } from '#/server/common/helpers/format-values.js'
import { findRecordInDataAsset } from '../questions/record-in-data-asset.js'
import { relationshipsMember, removeParameter } from './related-words.js'

/**
 * What a related resource is called on the pages (UI-PAGES.md section 5.9): a
 * data asset by its title and identifier, or by its identifier only when the
 * user can't see it (the API gives only that, A3), and an address outside the
 * catalogue by the address. Only an `https` address is a link (UD19).
 */

/**
 * @param {object} relationship - as the API sent it
 * @param {Map<string, object>} included
 * @returns {{ label: string, href: string|null }} `href` is for an `https`
 * address only
 */
export function targetOf(relationship, included) {
  const address = relationship.attributes?.targetResourceIdentifier ?? ''

  if (dataAssetIdentifierPattern.test(address)) {
    const title = relatedResource(relationship, 'target', included)?.attributes
      ?.titleName

    return {
      label: typeof title === 'string' ? `${title} (${address})` : address,
      href: null
    }
  }

  return { label: address, href: isHttpsAddress(address) ? address : null }
}

/**
 * The related resource that a page about one of them is for, which is "Page not
 * found" when it isn't there.
 * @param {Parameters<typeof findRecordInDataAsset>[0]} details
 * @returns {object} the relationship, as the API sent it
 */
export function findRelationship(details) {
  return findRecordInDataAsset(details, {
    member: relationshipsMember,
    parameter: removeParameter,
    what: 'a related resource'
  })
}

/**
 * Every related resource of a data asset, as the API sent them.
 * @param {object} data - the data asset
 * @param {Map<string, object>} included
 * @returns {object[]}
 */
export function relationshipsOf(data, included) {
  return relatedResources(data, relationshipsMember, included)
}
