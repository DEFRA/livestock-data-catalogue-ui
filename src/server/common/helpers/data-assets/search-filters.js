import {
  referenceCodePattern,
  uuidPattern
} from '#/server/common/helpers/catalogue-api/path-patterns.js'

/**
 * The 5 filters of the search page (UI-PAGES.md section 4.2), in the order the
 * page shows them. Each has:
 * - `parameter`: its query parameter in the page's address
 * - `apiFilter`: the API's `filter[...]` it becomes
 * - `facet`: where `meta.facets` gives its options and counts
 * - `names`: which list of names its values come from
 * - `pattern`: what a value looks like, checked before it is sent anywhere
 */
export const searchFilters = Object.freeze([
  {
    parameter: 'type',
    apiFilter: 'dataAssetType',
    facet: 'dataAssetType',
    legend: 'Data asset type',
    names: 'dataAssetTypes',
    pattern: referenceCodePattern
  },
  {
    parameter: 'domain',
    apiFilter: 'domain',
    facet: 'domain',
    legend: 'Domain',
    names: 'domains',
    pattern: referenceCodePattern
  },
  {
    parameter: 'category',
    apiFilter: 'category',
    facet: 'category',
    legend: 'Category',
    names: 'categories',
    pattern: referenceCodePattern
  },
  {
    parameter: 'organisation',
    apiFilter: 'organisation',
    facet: 'organisation',
    legend: 'Owning organisation',
    names: 'organisations',
    pattern: uuidPattern
  },
  {
    parameter: 'delivery-group',
    apiFilter: 'deliveryGroup',
    facet: 'deliveryGroup',
    legend: 'Delivery group',
    names: 'deliveryGroups',
    pattern: uuidPattern
  }
])
