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
  const differs = answer.trim() !== saved
  const message = differs ? conflictMessage(saved, savedLabel) : checkAgain

  return {
    summaryTitle: title,
    errorSummary: [{ text: message, href: `#${field.id}` }],
    fieldErrors: differs ? { [field.id]: { text: message } } : {}
  }
}
