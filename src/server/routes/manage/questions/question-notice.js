import {
  materiality,
  materialityOf,
  isMaterialMember,
  namedChangeWarning,
  savingSeenAtOnce,
  savingTakesItOut
} from '#/server/common/content/material-members.js'
import { publicationStates } from '#/server/common/helpers/data-assets/publication-state-tag.js'

/**
 * What saving will do to a published or deprecated data asset (UD15,
 * UI-PAGES.md section 1), which every page that changes one says first:
 *
 * - on a published data asset, a page whose every answer is material warns, and
 *   a page with both kinds names the material ones
 * - on a published data asset with no material answer on the page, and on any
 *   deprecated data asset, which catalogue users still see, the page says they
 *   will see the change at once
 * - a draft has nothing to say, because it isn't in the catalogue
 *
 * The UI's list of material members only decides these words. The API decides
 * what a change does, and says so in `meta.returnedToDraft`.
 */

function labelOf(field) {
  return field.label ?? field.question
}

/**
 * @param {string|null} state - the data asset's publication state
 * @param {{ member: string, label?: string, question?: string }[]} fields -
 * what the page asks
 * @returns {{ warning: string|null, inset: string|null }}
 */
export function noticeFor(state, fields) {
  const none = { warning: null, inset: null }

  if (state === publicationStates.deprecated) {
    return { ...none, inset: savingSeenAtOnce }
  }
  if (state !== publicationStates.published) {
    return none
  }

  const kind = materialityOf(fields.map(({ member }) => [member]))
  if (kind === materiality.all) {
    return { ...none, warning: savingTakesItOut }
  }
  if (kind === materiality.some) {
    const labels = fields
      .filter(({ member }) => isMaterialMember(member))
      .map(labelOf)
    return { ...none, warning: namedChangeWarning(labels) }
  }

  return { ...none, inset: savingSeenAtOnce }
}
