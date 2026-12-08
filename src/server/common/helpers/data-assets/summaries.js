import { dataAssetPath } from '#/server/common/helpers/catalogue-api/path-patterns.js'
import { relatedId } from '#/server/common/helpers/catalogue-api/json-api.js'
import {
  formatCalendarDate,
  truncateText
} from '#/server/common/helpers/format-values.js'

/**
 * Reads the data assets of a search or browse (GET /v1/data-assets) as what a
 * list of results shows: the title, a link, the start of the description,
 * and names instead of codes (UI-PAGES.md sections 4.1 and 4.2).
 */

const apiPrefix = '/v1'
const deprecatedState = 'DEPRECATED'
const descriptionLength = 200

/**
 * The address of a data asset's page. The identifier is checked first, so
 * nothing but an identifier can become part of an address.
 * @param {string} identifier
 * @returns {string} for example /data-assets/DA11111
 */
export function dataAssetHref(identifier) {
  // dataAssetPath checks the identifier; the API's /v1 prefix isn't ours
  return dataAssetPath(identifier).slice(apiPrefix.length)
}

/**
 * @param {{ data: object[] }} body - checked against dataAssetListDocument
 * @param {object} [names] - name maps for what a page shows, from
 * #/server/common/helpers/data-assets/names.js. A page that doesn't show a
 * name leaves its map out
 * @param {Map<string, string>} [names.dataAssetTypes]
 * @param {Map<string, string>} [names.domains]
 * @param {Map<string, string>} [names.organisations]
 */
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
