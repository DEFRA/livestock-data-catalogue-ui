import { readDataAssetSummaries } from '#/server/common/helpers/data-assets/summaries.js'
import { searchAddress } from '#/server/common/helpers/data-assets/search-address.js'

function browseRows(parameter, facet = []) {
  return facet.map(({ value, name, count }) => ({
    name,
    count,
    href: searchAddress({ selected: { [parameter]: [value] } })
  }))
}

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
