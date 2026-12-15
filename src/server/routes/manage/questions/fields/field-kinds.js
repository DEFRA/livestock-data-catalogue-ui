import { addressField } from './address-field.js'
import { bytesField } from './bytes-field.js'
import { choiceField, loadChoices } from './choice-field.js'
import { dateField } from './date-field.js'
import { frequencyField } from './frequency-field.js'
import { keywordsField } from './keywords-field.js'
import { searchedField } from './searched-field.js'
import { textField } from './text-field.js'
import { yesNoField } from './yes-no-field.js'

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

export function kindOf(field) {
  return fieldKinds[field.type]
}

export async function loadChoicesFor(client, fields) {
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

export function errorTargetOf(field, values) {
  return kindOf(field).errorTarget?.(field, values) ?? `#${field.id}`
}
