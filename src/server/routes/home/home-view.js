import { readDataAssetSummaries } from '#/server/common/helpers/data-assets/summaries.js'
import { searchAddress } from '#/server/common/helpers/data-assets/search-address.js'

/**
 * What the home page shows (UI-PAGES.md section 4.1), from the API's 5 most
 * recently updated data assets and the facets that count the catalogue.
 */

/**
 * A browse table: each domain or owning organisation that has at least 1
 * published or deprecated data asset, linking to its search. The API leaves
 * out a value with no data assets, so every row has at least 1.
 * @param {string} parameter - the search address parameter for the filter
 * @param {{ value: string, name: string, count: number }[]} [facet]
 */
function browseRows(parameter, facet = []) {
  return facet.map(({ value, name, count }) => ({
    name,
    count,
    href: searchAddress({ selected: { [parameter]: [value] } })
  }))
}

/**
 * @param {object} body - checked against dataAssetListDocument
 * @param {Map<string, string>} typeNames - the data asset types' names
 */
export function buildHomeView(body, typeNames) {
  return {
    hasDataAssets: body.meta.total > 0,
    domains: browseRows('domain', body.meta.facets?.domain),
    organisations: browseRows('organisation', body.meta.facets?.organisation),
    recentlyUpdated: readDataAssetSummaries(body, {
      dataAssetTypes: typeNames
    })
  }
}
