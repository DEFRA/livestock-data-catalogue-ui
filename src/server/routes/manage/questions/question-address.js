import { manageDataAssetAddress } from '../manage-paths.js'

/**
 * Where a question page is, and where it leads (UI-PAGES.md sections 1 and
 * 5.5): after saving, the section summary, or "Check before you publish" when
 * the user came from there.
 */

/**
 * The only place a question page returns to besides its section summary: the
 * `?return=publish` that "Check before you publish" adds to its links. Nothing
 * else is accepted, so the address can't send a user anywhere.
 */
export const returnToPublish = 'publish'

/**
 * @param {string} identifier
 * @param {{ path: string }} question
 * @returns {string} for example /manage/data-assets/DA11111/about/title
 */
export function questionAddress(identifier, question) {
  return manageDataAssetAddress(identifier, ...question.path.split('/'))
}

/**
 * The page the back link goes to, and where a save leads.
 * @param {object} options
 * @param {string} options.identifier
 * @param {{ section: string }} options.question
 * @param {string|undefined} options.returnTo - `publish`, or nothing
 * @param {(path: string) => string|null} options.links - from `linksFor`
 * @returns {string} "Check before you publish" when the user came from there
 * and it exists, otherwise the section summary
 */
export function leadsTo({ identifier, question, returnTo, links }) {
  const publish = returnTo === returnToPublish ? links('publish') : null

  return publish ?? manageDataAssetAddress(identifier, question.section)
}
