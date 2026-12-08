import { findRecordInDataAsset } from '../questions/record-in-data-asset.js'

/**
 * Finding the distribution that a page about one of them is for, in the data
 * asset the API sent (UI-PAGES.md section 5.7): "Page not found" for one that
 * isn't there (see `findRecordInDataAsset`).
 */

/**
 * @param {Parameters<typeof findRecordInDataAsset>[0]} details
 * @returns {object} the distribution, as the API sent it
 */
export function findDistribution(details) {
  return findRecordInDataAsset(details, {
    member: 'distributions',
    parameter: 'distributionId',
    what: 'a distribution'
  })
}

/**
 * What the pages call a distribution: its name.
 * @param {object} distribution - as the API sent it
 * @returns {string}
 */
export function nameOf(distribution) {
  return distribution.attributes?.name ?? 'this distribution'
}
