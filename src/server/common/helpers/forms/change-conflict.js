import { truncateText } from '#/server/common/helpers/format-values.js'

/**
 * Someone else changed a record while the user had its page open (412,
 * UI-PAGES.md section 3.1): the page is shown again with the user's own
 * answer kept and the new revision. A field whose latest saved value differs
 * from the user's answer says what it was changed to, and the error summary
 * links to it, or to the first field when none differs. The wording is for the
 * designer (UQ8).
 */

const maxSavedValueLength = 200
const checkAgain = 'Check your answer, then save it again'

/**
 * What a saved answer is called on the page, or null when there is none.
 */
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

/**
 * The message as text, and as markup too for a saved answer that has parts in
 * another language (WCAG 3.1.2). The caller has escaped `savedHtml`.
 */
function messageOf({ saved, savedLabel, savedHtml }) {
  const text = conflictMessage(saved, savedLabel)
  return savedHtml && saved !== ''
    ? { text, html: `Someone else changed this to ${savedHtml}. ${checkAgain}` }
    : { text }
}

/**
 * @typedef {object} ConflictField
 * @property {string} id - the field's ID, which the summary links to
 * @property {string} answer - what the user answered
 * @property {string} saved - what is saved now, as the form holds it
 * @property {string} [savedLabel] - what a saved choice is called, for a field
 * answered by choosing; text is shown as it is, cut when long
 * @property {string} [savedHtml] - the same with markup, for an answer with
 * words in another language. It is escaped by the caller
 */

/**
 * The conflict on a page that asks several questions: each field whose latest
 * saved value differs from the user's answer says what it was changed to, and
 * the summary links to each of them.
 * @param {object} options
 * @param {ConflictField[]} options.fields - every field the page asks, in the
 * order it shows them
 * @param {string} options.title - the error summary's title, which names the
 * kind of record
 * @returns {import('#/server/common/helpers/forms/form-checks.js').FormErrors & { summaryTitle: string }}
 */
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

/**
 * The conflict on a page that asks one question.
 * @param {object} options
 * @param {object} options.field - the field the page asks
 * @param {string} options.answer - what the user answered
 * @param {string} options.saved - what is saved now, as the form holds it
 * @param {string} [options.savedLabel] - what a saved choice is called, for a
 * field answered by choosing; text is shown as it is, cut when long
 * @param {string} options.title - the error summary's title, which names the
 * kind of record
 * @returns {import('#/server/common/helpers/forms/form-checks.js').FormErrors & { summaryTitle: string }}
 */
export function conflictErrors({ field, answer, saved, savedLabel, title }) {
  return conflictErrorsForFields({
    title,
    fields: [{ id: field.id, answer, saved, savedLabel }]
  })
}
