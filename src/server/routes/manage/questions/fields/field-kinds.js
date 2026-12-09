import { addressField } from './address-field.js'
import { bytesField } from './bytes-field.js'
import { choiceField, loadChoices } from './choice-field.js'
import { dateField } from './date-field.js'
import { frequencyField } from './frequency-field.js'
import { keywordsField } from './keywords-field.js'
import { searchedField } from './searched-field.js'
import { textField } from './text-field.js'
import { yesNoField } from './yes-no-field.js'

/**
 * The kinds of question a page can ask (UI-PAGES.md section 5.5), by the
 * `type` a question's field gives. Each has the same functions:
 *
 * - `formRule(field)`: how the route checks the shape of the form's fields
 * - `values(field, { data, included })`: the saved answer, as the form holds it
 * - `read(field, values)`: the answer from the form's fields, which `rule`
 *   checks
 * - `rule(field, choices)`: the Joi rule, with the page's own messages. It gives
 *   the answer as the API wants it
 * - `prepare(field, value, { client, data, included })` (optional): what the
 *   answer needs to be sent, such as the IDs of keywords, those the data asset
 *   has already and those that are found or added first
 * - `document(field, value)`: the attributes or relationships to send
 * - `view(field, context)`: the GOV.UK component's parameters
 * - `canonical(field, values)`: the answer in one form that can be compared,
 *   for a change someone else made first (412)
 * - `describe(field, context)`: what a saved answer is called, for the same
 *   message: `{ label?, html? }`
 * - `errorTarget(field, values)` (optional): where the error summary links to
 * - `pointers(field)`: the members the API names when an answer is wrong
 */
export const fieldKinds = {
  text: textField,
  address: addressField,
  bytes: bytesField,
  radios: choiceField,
  searched: searchedField,
  checkboxes: choiceField,
  date: dateField,
  frequency: frequencyField,
  keywords: keywordsField,
  yesNo: yesNoField
}

/**
 * @param {{ type: string }} field
 * @returns {typeof textField}
 */
export function kindOf(field) {
  return fieldKinds[field.type]
}

/**
 * What the page offers for each field that offers choices, by the field's ID.
 * @param {object} client
 * @param {object[]} fields
 * @returns {Promise<Record<string, object[]>>}
 */
export async function loadChoicesFor(client, fields) {
  // A question whose choices are what the page's search found (the replacement
  // of a data asset) has no list to read
  const offering = fields.filter(
    ({ type, isFoundBySearch }) =>
      (type === 'radios' || type === 'checkboxes') && !isFoundBySearch
  )
  const lists = await Promise.all(
    offering.map((field) => loadChoices(client, field))
  )

  return Object.fromEntries(
    offering.map((field, index) => [field.id, lists[index]])
  )
}

/**
 * Where the error summary's link to a field goes.
 * @param {object} field
 * @param {Record<string, unknown>} values - the answers on the page
 * @returns {string}
 */
export function errorTargetOf(field, values) {
  return kindOf(field).errorTarget?.(field, values) ?? `#${field.id}`
}
