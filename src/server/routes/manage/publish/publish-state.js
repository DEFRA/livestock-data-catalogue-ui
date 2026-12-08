/**
 * What publishing a data asset keeps for the confirmation page (UI-PAGES.md
 * section 5.11, UD23, interim decision 11): the identifier of the data asset
 * the user has just published, in their server-side session and nowhere else,
 * so the page shows only straight after publishing. An address typed, a copy of
 * the address, a reload or the Back button never shows a confirmation for
 * something that didn't happen.
 */

const publishedKey = 'dataAssetPublished'

/**
 * @param {import('@hapi/hapi').Request} request
 * @param {string} identifier - the data asset the user has just published
 */
export function rememberPublished(request, identifier) {
  request.yar.set(publishedKey, { identifier })
}

/**
 * Whether the user has just published this data asset. If so, it is forgotten,
 * so the confirmation shows once. Another data asset's is kept.
 * @param {import('@hapi/hapi').Request} request
 * @param {string} identifier
 * @returns {boolean}
 */
export function takePublished(request, identifier) {
  const published = request.yar.get(publishedKey)
  if (published?.identifier !== identifier) {
    return false
  }

  request.yar.clear(publishedKey)
  return true
}
