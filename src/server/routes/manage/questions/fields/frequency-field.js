import Joi from 'joi'

import { textFieldView } from '#/server/common/helpers/forms/field-view.js'
import { formField } from '#/server/common/helpers/forms/form-checks.js'

/**
 * The review frequency, a whole number of months (UI-PAGES.md section 5.5).
 * Before checking it, the UI ignores spaces, commas and a typed "month" or
 * "months" (the Text input guidance): "1,2", "12 months" and " 12 " are 12. A
 * blank answer is sent as `null`, which removes it. Whether the number is in
 * range is for the API (`REVIEW_FREQUENCY_TOO_LOW` and
 * `REVIEW_FREQUENCY_TOO_HIGH`), which the page shows on the field.
 */

const ignoredCharacters = /[\s,]/g
const typedUnit = /months?$/i
const wholeNumber = /^\d{1,9}$/
const radix = 10

/**
 * @param {string} answer - what the user typed
 * @returns {{ status: 'blank' } | { status: 'valid', months: number } | { status: 'invalid' }}
 */
export function readFrequency(answer) {
  const text = answer.replaceAll(ignoredCharacters, '').replace(typedUnit, '')

  if (text === '') {
    return { status: 'blank' }
  }
  return wholeNumber.test(text)
    ? { status: 'valid', months: Number.parseInt(text, radix) }
    : { status: 'invalid' }
}

export function monthsText(months) {
  return `${months} ${months === 1 ? 'month' : 'months'}`
}

export const frequencyField = {
  inputs: (field) => [field.id],

  formRule: (field) => ({ [field.id]: formField }),

  values: (field, { data }) => {
    const months = data.attributes[field.member]
    return { [field.id]: Number.isInteger(months) ? String(months) : '' }
  },

  read: (field, values) => values[field.id] ?? '',

  rule: (field) =>
    Joi.any().custom((answer, helpers) => {
      const outcome = readFrequency(answer)

      if (outcome.status === 'invalid') {
        return helpers.message(field.messages.NOT_A_WHOLE_NUMBER)
      }
      return outcome.status === 'valid' ? outcome.months : null
    }),

  document: (field, value) => ({ attributes: { [field.member]: value } }),

  view: textFieldView,

  canonical(field, values) {
    const outcome = readFrequency(values[field.id] ?? '')
    return outcome.status === 'valid' ? String(outcome.months) : ''
  },

  describe(field, { values }) {
    const outcome = readFrequency(values[field.id] ?? '')
    return {
      label: outcome.status === 'valid' ? monthsText(outcome.months) : undefined
    }
  },

  pointers: (field) => [`/data/attributes/${field.member}`]
}
