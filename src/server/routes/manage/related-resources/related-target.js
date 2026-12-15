import {
  relatedResource,
  relatedResources
} from '#/server/common/helpers/catalogue-api/json-api.js'
import { dataAssetIdentifierPattern } from '#/server/common/helpers/catalogue-api/path-patterns.js'
import { isHttpsAddress } from '#/server/common/helpers/format-values.js'
import { findRecordInDataAsset } from '../questions/record-in-data-asset.js'
import { relationshipsMember, removeParameter } from './related-words.js'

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

export function findRelationship(details) {
  return findRecordInDataAsset(details, {
    member: relationshipsMember,
    parameter: removeParameter,
    what: 'a related resource'
  })
}

export function relationshipsOf(data, included) {
  return relatedResources(data, relationshipsMember, included)
}
