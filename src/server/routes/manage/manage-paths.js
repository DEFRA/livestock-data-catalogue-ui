import { dataAssetIdentifierPattern } from '#/server/common/helpers/catalogue-api/path-patterns.js'

/**
 * The addresses of the manage pages (UI-PAGES.md section 5). "Manage address"
 * is `/manage/data-assets/{identifier}`, and every page about one data asset
 * is an address after it. Built here, so an identifier is checked before it
 * becomes part of an address.
 */

export const manageAddress = '/manage/data-assets'
export const createAddress = `${manageAddress}/create`

/**
 * The address of a data asset's manage page, or of a page after it.
 * @param {string} identifier - a data asset's identifier
 * @param {...string} segments - fixed parts the code writes, such as 'about'
 * or 'review/record', never user input
 * @returns {string} for example /manage/data-assets/DA11111/about
 */
export function manageDataAssetAddress(identifier, ...segments) {
  if (
    typeof identifier !== 'string' ||
    !dataAssetIdentifierPattern.test(identifier)
  ) {
    throw new TypeError('A manage address needs a data asset identifier')
  }

  return [manageAddress, identifier, ...segments].join('/')
}
