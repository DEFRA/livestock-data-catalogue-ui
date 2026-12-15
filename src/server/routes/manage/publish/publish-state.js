const publishedKey = 'dataAssetPublished'
const shownForMinutes = 2
const millisecondsInMinute = 60_000
export const shownForMilliseconds = shownForMinutes * millisecondsInMinute

export function rememberPublished(request, identifier, now = Date.now()) {
  request.yar.set(publishedKey, { identifier, at: now })
}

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
