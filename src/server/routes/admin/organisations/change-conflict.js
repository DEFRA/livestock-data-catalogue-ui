import { truncateText } from '#/server/common/helpers/format-values.js'
import { noParent } from './organisation-fields.js'
import { nameNotAvailable } from './organisation-list-view.js'

/**
 * Someone else changed the organisation while the user had the page open (412,
 * UI-PAGES.md section 3.1): the page is shown again with the user's own
 * answer kept and the new revision. A field whose latest saved value differs
 * from the user's answer says what it was changed to, and the error summary
 * links to it, or to the first field when none differs. The wording is for the
 * designer (UQ8).
 */

const maxSavedValueLength = 200
const checkAgain = 'Check your answer, then save it again'
export const conflictTitle =
  'Someone else changed this organisation after you opened this page'

function nameIn(list, id) {
  return list.find((item) => item.id === id)?.name ?? nameNotAvailable
}

/**
 * What a saved answer is called on the page, or null when there is none.
 */
function savedAnswerName(field, saved, choices) {
  if (saved === '') {
    return null
  }

  switch (field.id) {
    case 'organisationType':
      return nameIn(choices.types, saved)
    case 'parentOrganisation':
      return saved === noParent ? 'None' : nameIn(choices.organisations, saved)
    default:
      return truncateText(saved, maxSavedValueLength)
  }
}

function conflictMessage(field, saved, choices) {
  const name = savedAnswerName(field, saved, choices)
  const change = name === null ? 'removed this' : `changed this to ${name}`
  return `Someone else ${change}. ${checkAgain}`
}

/**
 * @param {object} options
 * @param {object} options.field - the field the page asks
 * @param {string} options.answer - what the user answered
 * @param {string} options.saved - what is saved now, as the form holds it
 * @param {{ types: object[], organisations: object[] }} options.choices
 * @param {string} [options.title] - the error summary's title, which names
 * the kind of record
 * @returns {import('../admin-form.js').FormErrors & { summaryTitle: string }}
 */
export function conflictErrors({
  field,
  answer,
  saved,
  choices,
  title = conflictTitle
}) {
  const differs = answer.trim() !== saved
  const message = differs ? conflictMessage(field, saved, choices) : checkAgain

  return {
    summaryTitle: title,
    errorSummary: [{ text: message, href: `#${field.id}` }],
    fieldErrors: differs ? { [field.id]: { text: message } } : {}
  }
}
