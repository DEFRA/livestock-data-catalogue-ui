import {
  materiality,
  materialityOf,
  isMaterialMember,
  namedChangeWarning,
  savingSeenAtOnce,
  savingTakesItOut
} from '#/server/common/content/material-members.js'
import { publicationStates } from '#/server/common/helpers/data-assets/publication-state-tag.js'

function labelOf(field) {
  return field.label ?? field.question
}

function changedMemberOf(field) {
  return field.changes ?? field.member
}

export function noticeFor(state, fields) {
  const none = { warning: null, inset: null }

  if (state === publicationStates.deprecated) {
    return { ...none, inset: savingSeenAtOnce }
  }
  if (state !== publicationStates.published) {
    return none
  }

  const kind = materialityOf(fields.map((field) => [changedMemberOf(field)]))
  if (kind === materiality.all) {
    return { ...none, warning: savingTakesItOut }
  }
  if (kind === materiality.some) {
    const labels = fields
      .filter((field) => isMaterialMember(changedMemberOf(field)))
      .map(labelOf)
    return { ...none, warning: namedChangeWarning(labels) }
  }

  return { ...none, inset: savingSeenAtOnce }
}
