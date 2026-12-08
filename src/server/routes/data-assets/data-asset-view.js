import {
  indexIncluded,
  relatedId
} from '#/server/common/helpers/catalogue-api/json-api.js'
import { todayInLondon } from '#/server/common/helpers/london-date.js'
import { buildDistributionCards } from './data-asset-distributions.js'
import {
  buildRelatedGroups,
  findReplacement,
  isVisibleState
} from './data-asset-related.js'
import { buildSections } from './data-asset-sections.js'

/**
 * Everything the data asset page shows (UI-PAGES.md section 4.3), as names
 * rather than codes, and only the current Data Owner, Data Stewards and Data
 * Custodians.
 */

const deprecatedState = 'DEPRECATED'
const manageAddress = '/manage/data-assets'

/**
 * Whether catalogue users can see a data asset: it is published or deprecated.
 * A draft or retired one shows "Page not found" even to its managers, who use
 * the preview instead, and so does one with no publication state, because the
 * page fails closed.
 * @param {object} document - the API's answer, checked against
 * dataAssetDocument
 * @returns {boolean}
 */
export function isVisibleDataAsset(document) {
  return isVisibleState(relatedId(document.data, 'publicationState'))
}

/**
 * @param {object} document - the API's answer, checked against
 * dataAssetDocument, for a data asset that isVisibleDataAsset
 * @param {Record<string, Map<string, object>>} lists - from loadDataAssetLists
 * @param {string} [today] - the date in London, for who is responsible now
 */
export function buildDataAssetPage(document, lists, today = todayInLondon()) {
  const { data } = document
  const state = relatedId(data, 'publicationState')
  const context = { data, included: indexIncluded(document), lists, today }
  const sections = buildSections(context)
  const distributions = buildDistributionCards(context)

  return {
    title: data.attributes.titleName,
    description: data.attributes.description,
    // The link only shows a way in. The manage pages and the API check again
    manageHref:
      data.meta?.permissions?.canManage === true
        ? `${manageAddress}/${data.id}`
        : null,
    isDeprecated: state === deprecatedState,
    replacement: findReplacement(context),
    sections,
    distributions,
    relatedGroups: buildRelatedGroups(context)
  }
}
