/**
 * What publishing a data asset keeps for the confirmation page (UI-PAGES.md
 * section 5.11, UD23, interim decision 11): the identifier of the data asset
 * the user has just published, and when, in their server-side session and
 * nowhere else, so the page shows only straight after publishing. An address
 * typed, a copy of the address, a reload or the Back button never shows a
 * confirmation for something that didn't happen, and one the user never went to
 * is forgotten after 2 minutes, so it can't turn up much later.
 */

const publishedKey = 'dataAssetPublished'
const shownForMinutes = 2
const millisecondsInMinute = 60_000
export const shownForMilliseconds = shownForMinutes * millisecondsInMinute

/**
 * @param {import('@hapi/hapi').Request} request
 * @param {string} identifier - the data asset the user has just published
 * @param {number} [now] - the time in milliseconds, for tests
 */
export function rememberPublished(request, identifier, now = Date.now()) {
  request.yar.set(publishedKey, { identifier, at: now })
}

/**
 * Whether the user has just published this data asset, within the last 2
 * minutes. If so, it is forgotten, so the confirmation shows once. One that is
 * older is forgotten too, and another data asset's is kept.
 * @param {import('@hapi/hapi').Request} request
 * @param {string} identifier
 * @param {number} [now] - the time in milliseconds, for tests
 * @returns {boolean}
 */
export function takePublished(request, identifier, now = Date.now()) {
  const published = request.yar.get(publishedKey)
  if (published?.identifier !== identifier) {
    return false
  }

  request.yar.clear(publishedKey)
  return (
    typeof published.at === 'number' &&
    now - published.at <= shownForMilliseconds
  )
}
