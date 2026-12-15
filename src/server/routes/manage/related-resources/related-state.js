const key = 'relatedResource'

const keptMinutes = 30
const millisecondsInMinute = 60_000
export const keptForMilliseconds = keptMinutes * millisecondsInMinute

function isRecent(keptAt) {
  return (
    typeof keptAt === 'number' && Date.now() - keptAt <= keptForMilliseconds
  )
}

export function keepRelatedAnswers(request, answers) {
  request.yar.set(key, {
    dataAsset: request.params.identifier,
    relationshipType: answers.relationshipType,
    isInCatalogue: answers.isInCatalogue,
    keptAt: Date.now()
  })
}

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

export function forgetRelatedAnswers(request) {
  request.yar.clear(key)
}
