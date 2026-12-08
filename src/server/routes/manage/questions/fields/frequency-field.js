import Joi from 'joi'

import { textFieldView } from '#/server/common/helpers/forms/field-view.js'
import { formField } from '#/server/common/helpers/forms/form-checks.js'

/**
 * The review frequency, a whole number of months (UI-PAGES.md section 5.5).
 * Before checking it, the UI ignores spaces, commas and a typed "month" or
 * "months" (the Text input guidance): "1,2", "12 months" and " 12 " are 12. A
 * blank answer is sent as `null`, which removes it. Any string of digits is a
 * number, however long: one over the most the API allows gets the same words as
 * the API's `REVIEW_FREQUENCY_TOO_HIGH`, and is never sent. Whether a number
 * is at least 1 is for the API (`REVIEW_FREQUENCY_TOO_LOW`), which the page
 * shows on the field.
 */

const ignoredCharacters = /[\s,]/g
const typedUnit = /months?$/i
const wholeNumber = /^\d+$/
const leadingZeros = /^0+(?=\d)/
// The most the API allows (S06: 120 months)
export const maxMonths = 120
const maxMonthsDigits = String(maxMonths).length
const radix = 10

/**
 * @param {string} answer - what the user typed
 * @returns {{ status: 'blank' } | { status: 'valid', months: number } | { status: 'tooHigh' } | { status: 'invalid' }}
 */
export function readFrequency(answer) {
  const text = answer.replaceAll(ignoredCharacters, '').replace(typedUnit, '')

  if (text === '') {
    return { status: 'blank' }
  }
  if (!wholeNumber.test(text)) {
    return { status: 'invalid' }
  }

  // Compared by length first, so a very long number is never made a number
  const significant = text.replace(leadingZeros, '')
  const months =
    significant.length > maxMonthsDigits
      ? Number.POSITIVE_INFINITY
      : Number.parseInt(significant, radix)
  return months > maxMonths
    ? { status: 'tooHigh' }
    : { status: 'valid', months }
}

export function monthsText(months) {
  return `${months} ${months === 1 ? 'month' : 'months'}`
}

export const frequencyField = {
  formRule: (field) => ({ [field.id]: formField }),

  values: (field, { data }) => {
    const months = data.attributes[field.member]
    return { [field.id]: Number.isInteger(months) ? String(months) : '' }
  },

  read: (field, values) => values[field.id] ?? '',

  // Always gives the months as text, empty for none, or throws the words of
  // the problem, which the `any.custom` message shows as they are
  rule: (field) =>
    Joi.any()
      .custom((answer) => {
        const outcome = readFrequency(answer)

        if (outcome.status === 'invalid') {
          throw new Error(field.messages.NOT_A_WHOLE_NUMBER)
        }
        if (outcome.status === 'tooHigh') {
          throw new Error(field.messages.REVIEW_FREQUENCY_TOO_HIGH)
        }
        return outcome.status === 'valid' ? String(outcome.months) : ''
      })
      .messages({ 'any.custom': '{{#error.message}}' }),

  // A blank answer removes the old one
  document: (field, value) => ({
    attributes: {
      [field.member]: value === '' ? null : Number.parseInt(value, radix)
    }
  }),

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
