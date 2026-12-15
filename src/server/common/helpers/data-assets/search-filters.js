import {
  referenceCodePattern,
  uuidPattern
} from '#/server/common/helpers/catalogue-api/path-patterns.js'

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
