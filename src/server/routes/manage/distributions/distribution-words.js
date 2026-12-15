import { manageDataAssetAddress } from '../manage-paths.js'

export const section = 'distributions'

export const distributionsMember = 'distributions'

export const distributionsInclude = 'distributions'
export const summaryInclude = 'distributions,distributions.dataService'

export const maxDistributions = 50
export const distributionsFull = `A data asset can have up to ${maxDistributions} distributions`

export const eventStreamCode = 'EVENT_STREAM'

export const newDataServiceValue = 'new'

const idParameter = 'distributionId'
export const distributionPath = `${section}/{${idParameter}}`

export function pageOf(slug) {
  return `${distributionPath}/${slug}`
}

export function addressOf(id, slug) {
  return `${section}/${id}/${slug}`
}

export function summaryHref(identifier) {
  return manageDataAssetAddress(identifier, section)
}
