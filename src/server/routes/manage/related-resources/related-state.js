/**
 * What the first page of adding a related resource keeps for the pages after
 * it (UI-PAGES.md section 5.9): how it is related, and whether it is in the
 * catalogue. It is kept in the user's server-side session until the related
 * resource is saved, never in an address, and only for the data asset the user
 * is adding to, so an answer for one data asset is never used for another. Only
 * strings are kept, and what is read back is checked to be strings.
 */

const key = 'relatedResource'

/**
 * @param {import('@hapi/hapi').Request} request
 * @param {{ relationshipType: string, isInCatalogue: string }} answers - as
 * the first page checked them
 */
export function keepRelatedAnswers(request, answers) {
  request.yar.set(key, {
    dataAsset: request.params.identifier,
    relationshipType: answers.relationshipType,
    isInCatalogue: answers.isInCatalogue
  })
}

/**
 * @param {import('@hapi/hapi').Request} request
 * @returns {{ relationshipType: string, isInCatalogue: string }|null} null when
 * nothing is kept for this data asset
 */
export function keptRelatedAnswers(request) {
  const kept = request.yar.get(key)
  const isKept =
    kept?.dataAsset === request.params.identifier &&
    typeof kept.relationshipType === 'string' &&
    typeof kept.isInCatalogue === 'string'

  return isKept
    ? {
        relationshipType: kept.relationshipType,
        isInCatalogue: kept.isInCatalogue
      }
    : null
}

/**
 * @param {import('@hapi/hapi').Request} request
 */
export function forgetRelatedAnswers(request) {
  request.yar.clear(key)
}
