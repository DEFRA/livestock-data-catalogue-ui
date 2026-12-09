/**
 * What deprecating, retiring or deleting a data asset keeps for its outcome page
 * (UI-PAGES.md section 5.19, UD23, interim decision 11): what the user has just
 * done, and when, in their server-side session and nowhere else, so the page
 * shows only straight after the action. An address typed, a copy of the address,
 * a reload or the Back button never shows a confirmation for something that
 * didn't happen, and one the user never went to is forgotten after 2 minutes, as
 * the confirmation of publishing is (publish-state.js). Only the last action is
 * kept.
 */

import { shownForMilliseconds } from '../publish/publish-state.js'

const outcomeKey = 'dataAssetOutcome'

export const outcomeKinds = Object.freeze({
  deprecated: 'deprecated',
  retired: 'retired',
  deleted: 'deleted'
})

/**
 * @typedef {object} Outcome
 * @property {string} kind - one of `outcomeKinds`
 * @property {string} identifier - the data asset the user acted on
 * @property {string|null} [replacement] - for a deprecation, the title of the
 * data asset that replaces it, if one does. Public catalogue data, kept only
 * until the page is shown
 */

/**
 * @param {import('@hapi/hapi').Request} request
 * @param {Outcome} outcome
 * @param {number} [now] - the time in milliseconds, for tests
 */
export function rememberOutcome(request, outcome, now = Date.now()) {
  request.yar.set(outcomeKey, { ...outcome, at: now })
}

/**
 * What the user has just done, if it is this kind of action (on this data asset,
 * when the page is about one), within the last 2 minutes. If so, it is
 * forgotten, so the page shows once. One that is older is forgotten too, and
 * another action's is kept.
 * @param {import('@hapi/hapi').Request} request
 * @param {object} wanted
 * @param {string} wanted.kind - one of `outcomeKinds`
 * @param {string} [wanted.identifier] - the data asset, for a page about one
 * @param {number} [now] - the time in milliseconds, for tests
 * @returns {Outcome|null}
 */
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
