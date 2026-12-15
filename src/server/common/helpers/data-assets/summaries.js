import { dataAssetPath } from '#/server/common/helpers/catalogue-api/path-patterns.js'
import { relatedId } from '#/server/common/helpers/catalogue-api/json-api.js'
import {
  formatCalendarDate,
  truncateText
} from '#/server/common/helpers/format-values.js'

const apiPrefix = '/v1'
const deprecatedState = 'DEPRECATED'
const descriptionLength = 200

export function dataAssetHref(identifier) {
  return dataAssetPath(identifier).slice(apiPrefix.length)
}

export function readDataAssetSummaries(body, names = {}) {
  const {
    dataAssetTypes = new Map(),
    domains = new Map(),
    organisations = new Map()
  } = names

  return body.data.map((dataAsset) => ({
    identifier: dataAsset.id,
    href: dataAssetHref(dataAsset.id),
    title: dataAsset.attributes.titleName,
    description: truncateText(
      dataAsset.attributes.description,
      descriptionLength
    ),
    isDeprecated: relatedId(dataAsset, 'publicationState') === deprecatedState,
    typeName: dataAssetTypes.get(relatedId(dataAsset, 'dataAssetType')),
    domainName: domains.get(relatedId(dataAsset, 'domain')),
    organisationName: organisations.get(relatedId(dataAsset, 'organisation')),
    lastUpdated: formatCalendarDate(dataAsset.attributes.modificationDate)
  }))
}
