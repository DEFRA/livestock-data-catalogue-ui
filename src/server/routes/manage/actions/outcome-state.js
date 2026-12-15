import { shownForMilliseconds } from '../publish/publish-state.js'

const outcomeKey = 'dataAssetOutcome'

export const outcomeKinds = Object.freeze({
  deprecated: 'deprecated',
  retired: 'retired',
  deleted: 'deleted'
})

export function rememberOutcome(request, outcome, now = Date.now()) {
  request.yar.set(outcomeKey, { ...outcome, at: now })
}

export function takeOutcome(request, { kind, identifier }, now = Date.now()) {
  const outcome = request.yar.get(outcomeKey)
  const isWanted =
    outcome?.kind === kind &&
    (identifier === undefined || outcome.identifier === identifier)
  if (!isWanted) {
    return null
  }

  request.yar.clear(outcomeKey)
  return typeof outcome.at === 'number' &&
    now - outcome.at <= shownForMilliseconds
    ? outcome
    : null
}
