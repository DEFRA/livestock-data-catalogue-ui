import { dataAssetIdentifierPattern } from '#/server/common/helpers/catalogue-api/path-patterns.js'

export const manageAddress = '/manage/data-assets'
export const createAddress = `${manageAddress}/create`

export function manageDataAssetAddress(identifier, ...segments) {
  if (
    typeof identifier !== 'string' ||
    !dataAssetIdentifierPattern.test(identifier)
  ) {
    throw new TypeError('A manage address needs a data asset identifier')
  }

  return [manageAddress, identifier, ...segments].join('/')
}
