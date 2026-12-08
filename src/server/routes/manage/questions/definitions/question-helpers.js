import { capitalised } from '#/server/common/helpers/format-values.js'

/**
 * What the question definitions share (UI-PAGES.md section 5.5). A question is
 * one page: its address after the manage address, the section whose summary it
 * returns to, its heading and its fields, which are what it asks. A field has
 * the `type` of question (see fields/field-kinds.js), the API's `member` it
 * saves, the words of its label, hint and errors (`messages`, by the check's
 * name or the API's code), and what its type needs. A definition says each
 * thing once, and `defineQuestion` works out the rest:
 *
 * - the field's `id` (the form field's name and the element's ID) is its
 *   `member`
 * - it is required when it has a `REQUIRED` message, and optional when it has
 *   none, so the words and the rule can't disagree
 * - a choice names its `list` once, which is also the type of its records
 *   (`people` for the registered people)
 * - the type says how it is drawn: keywords are a textarea, a number is a
 *   small box, and text is a box unless it says `characterCount`
 */

export const personalDataHint =
  'do not include personal data or anything above OFFICIAL'

const maxDescriptionLength = 2000
const maxNameLength = 200

/**
 * @param {object} field - as a definition writes it
 * @returns {object} the field with what is worked out from it
 */
function completeField(field) {
  return {
    ...field,
    id: field.member,
    isRequired: Boolean(field.messages?.REQUIRED)
  }
}

/**
 * A page, with each of its fields completed.
 * @param {object} page
 * @param {string} page.path
 * @param {string} page.section - the section summary the page returns to
 * @param {string} page.heading - the page's title, and its heading when it
 * asks more than one question
 * @param {string} [page.include] - what the page needs included with the data
 * asset
 * @param {object} [page.afterFields] - words and links after the questions
 * @param {object[]} page.fields
 */
export function defineQuestion({ fields, ...page }) {
  return { ...page, fields: fields.map(completeField) }
}

/**
 * A page that asks one question: the question is the page's heading.
 * @param {object} page - as `defineQuestion` takes, but with one `field`
 * instead of `fields`
 */
export function singleQuestion({ field, ...page }) {
  return defineQuestion({
    ...page,
    fields: [{ ...field, question: page.heading }]
  })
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
export function descriptionField({ member, hint, required, name }) {
  return {
    type: 'text',
    control: 'characterCount',
    member,
    maxLength: maxDescriptionLength,
    hint: `${hint} – ${personalDataHint}`,
    messages: textMessages({ name, max: maxDescriptionLength, required })
  }
}

/**
 * A short answer in a box, of at most 200 characters unless `max` says more
 * (the data model's limits, UI-PAGES.md section 1)
 */
export function shortTextField({
  member,
  name,
  required,
  max = maxNameLength,
  ...field
}) {
  return {
    type: 'text',
    member,
    maxLength: max,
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
 * (UI-PAGES.md section 1). Only a date that is needed has "Enter [date name]",
 * which is also what makes it required.
 * @param {string} dateName - such as "the date the data asset was created"
 * @param {boolean} isRequired
 */
export function dateMessages(dateName, isRequired) {
  const realDate = `${capitalised(dateName)} must be a real date`

  return {
    ...(isRequired ? { REQUIRED: `Enter ${dateName}` } : {}),
    NOT_A_DATE: realDate,
    NOT_A_REAL_DATE: realDate
  }
}
