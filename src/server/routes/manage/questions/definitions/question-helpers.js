import { capitalised } from '#/server/common/helpers/format-values.js'

/**
 * What the question definitions share (UI-PAGES.md section 5.5). A question is
 * one page: its address after the manage address, the section whose summary it
 * returns to, its heading and its fields, which are what it asks. A field has
 * the `type` of question (see fields/field-kinds.js), the API's `member` it
 * saves, the words of its label, hint and errors (`messages`, by the check's
 * name or the API's code), and what its type needs.
 */

export const personalDataHint =
  'do not include personal data or anything above OFFICIAL'

const maxDescriptionLength = 2000
const maxNameLength = 200

/**
 * A page that asks one question: the question is the page's heading.
 * @param {object} page
 * @param {string} page.path
 * @param {string} page.section - the section summary the page returns to
 * @param {string} page.heading - the question, which is the page's title and
 * its heading
 * @param {string} [page.include] - what the page needs included with the data
 * asset
 * @param {object} [page.afterFields] - words and links after the question
 * @param {object} page.field
 */
export function singleQuestion({ field, ...page }) {
  return { ...page, fields: [{ ...field, question: page.heading }] }
}

/**
 * The words of a text answer that has a limit.
 * @param {object} options
 * @param {string} options.name - such as "Title", which the message starts with
 * @param {number} options.max
 * @param {string} [options.required] - the message for a blank answer
 */
export function textMessages({ name, max, required }) {
  return {
    ...(required ? { REQUIRED: required } : {}),
    TOO_LONG: `${name} must be ${max.toLocaleString('en-GB')} characters or fewer`
  }
}

/** Free text of at most 2,000 characters, with the hint about personal data */
export function descriptionField({ id, hint, required, name }) {
  return {
    type: 'text',
    control: 'characterCount',
    id,
    member: id,
    maxLength: maxDescriptionLength,
    isRequired: Boolean(required),
    hint: `${hint} – ${personalDataHint}`,
    messages: textMessages({ name, max: maxDescriptionLength, required })
  }
}

/**
 * A short answer in a box, of at most 200 characters unless `max` says more
 * (the data model's limits, UI-PAGES.md section 1)
 */
export function shortTextField({
  id,
  name,
  required,
  max = maxNameLength,
  ...field
}) {
  return {
    type: 'text',
    control: 'text',
    id,
    member: id,
    maxLength: max,
    isRequired: Boolean(required),
    ...field,
    messages: {
      ...textMessages({ name, max, required }),
      ...field.messages
    }
  }
}

/**
 * The words of a question answered from a list. An answer the list doesn't
 * have (`UNKNOWN_CODE`) gets the same message as no answer.
 * @param {string} message
 */
export function chooseMessages(message) {
  return { REQUIRED: message, UNKNOWN_CODE: message }
}

/**
 * The words of a date, with the dates pattern's wording
 * (UI-PAGES.md section 1).
 * @param {string} dateName - such as "the date the data asset was created"
 */
export function dateMessages(dateName) {
  const realDate = `${capitalised(dateName)} must be a real date`

  return {
    REQUIRED: `Enter ${dateName}`,
    NOT_A_DATE: realDate,
    NOT_A_REAL_DATE: realDate
  }
}
