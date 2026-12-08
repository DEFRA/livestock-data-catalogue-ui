import { manageDataAssetAddress } from '../manage-paths.js'

/**
 * The words and the codes the pages about distributions share (UI-PAGES.md
 * section 5.7). The wording is for the designer (UQ8).
 */

export const section = 'distributions'

/**
 * Every member of a distribution is material (UD15): adding, removing or
 * changing one sends a published data asset back to Draft. This is the member
 * of the data asset that the pages change.
 */
export const distributionsMember = 'distributions'

/**
 * What the pages need included to find and name the distribution the address
 * names, and its data service.
 */
export const distributionsInclude = 'distributions'
export const summaryInclude = 'distributions,distributions.dataService'

/**
 * The most a data asset can have, from the data model (BQ6, section 6) and the
 * contract, which gives the same words. A test compares them.
 */
export const maxDistributions = 50
export const distributionsFull = `A data asset can have up to ${maxDistributions} distributions`

/** The distribution type that has a broker and a topic (S18) */
export const eventStreamCode = 'EVENT_STREAM'

/** What the data service question's last choice is, which adds one first */
export const newDataServiceValue = 'new'

const idParameter = 'distributionId'
export const distributionPath = `${section}/{${idParameter}}`

/**
 * The path of one of a distribution's pages after the manage address, with the
 * ID in braces for the registry and `linksFor` to fill in.
 * @param {string} slug - such as `type`
 * @returns {string} for example `distributions/{distributionId}/type`
 */
export function pageOf(slug) {
  return `${distributionPath}/${slug}`
}

/**
 * The same, with the distribution's own ID, for the address of the page.
 * @param {string} id - a distribution's ID, checked as a UUID by the route
 * @param {string} slug
 * @returns {string} for example `distributions/00000000-…/type`
 */
export function addressOf(id, slug) {
  return `${section}/${id}/${slug}`
}

/**
 * Where the refusals lead back to.
 * @param {string} identifier - a data asset's identifier
 */
export function summaryHref(identifier) {
  return manageDataAssetAddress(identifier, section)
}
