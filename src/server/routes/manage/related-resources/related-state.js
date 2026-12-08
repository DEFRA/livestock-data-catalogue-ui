/**
 * What the first page of adding a related resource keeps for the pages after
 * it (UI-PAGES.md section 5.9): how it is related, and whether it is in the
 * catalogue. It is kept in the user's server-side session until the related
 * resource is saved or 30 minutes pass, never in an address, and only for the
 * data asset the user is adding to, so an answer for one data asset is never
 * used for another. Only strings and the time it was kept are kept, and what is
 * read back is checked.
 */

const key = 'relatedResource'

/**
 * How long the answers are kept: a user who has stopped for longer starts again
 * (the session lasts hours, and the answers are only for the minutes it takes to
 * add one).
 */
const keptMinutes = 30
const millisecondsInMinute = 60_000
export const keptForMilliseconds = keptMinutes * millisecondsInMinute

/** Whether a time that something was kept is within the time it is kept for */
function isRecent(keptAt) {
  return (
    typeof keptAt === 'number' && Date.now() - keptAt <= keptForMilliseconds
  )
}

/**
 * @param {import('@hapi/hapi').Request} request
 * @param {{ relationshipType: string, isInCatalogue: string }} answers - as
 * the first page checked them
 */
export function keepRelatedAnswers(request, answers) {
  request.yar.set(key, {
    dataAsset: request.params.identifier,
    relationshipType: answers.relationshipType,
    isInCatalogue: answers.isInCatalogue,
    keptAt: Date.now()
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
    typeof kept.isInCatalogue === 'string' &&
    isRecent(kept.keptAt)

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
