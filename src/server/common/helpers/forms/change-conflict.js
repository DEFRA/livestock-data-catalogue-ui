import { truncateText } from '#/server/common/helpers/format-values.js'

const maxSavedValueLength = 200
const checkAgain = 'Check your answer, then save it again'

function savedAnswerName(saved, savedLabel) {
  if (saved === '') {
    return null
  }

  return savedLabel ?? truncateText(saved, maxSavedValueLength)
}

function conflictMessage(saved, savedLabel) {
  const name = savedAnswerName(saved, savedLabel)
  const change = name === null ? 'removed this' : `changed this to ${name}`
  return `Someone else ${change}. ${checkAgain}`
}

function messageOf({ saved, savedLabel, savedHtml }) {
  const text = conflictMessage(saved, savedLabel)
  return savedHtml && saved !== ''
    ? { text, html: `Someone else changed this to ${savedHtml}. ${checkAgain}` }
    : { text }
}

export function conflictErrorsForFields({ fields, title }) {
  const differing = fields.filter(
    ({ answer, saved }) => answer.trim() !== saved
  )
  const shown = differing.length > 0 ? differing : fields.slice(0, 1)

  return {
    summaryTitle: title,
    errorSummary: shown.map((field) => ({
      ...(differing.length > 0 ? messageOf(field) : { text: checkAgain }),
      href: `#${field.id}`
    })),
    fieldErrors: Object.fromEntries(
      differing.map((field) => [field.id, messageOf(field)])
    )
  }
}

export function conflictErrors({ field, answer, saved, savedLabel, title }) {
  return conflictErrorsForFields({
    title,
    fields: [{ id: field.id, answer, saved, savedLabel }]
  })
}
