import Joi from 'joi'

import { textFieldView } from '#/server/common/helpers/forms/field-view.js'
import { formField } from '#/server/common/helpers/forms/form-checks.js'

const ignoredCharacters = /[\s,]/g
const typedUnit = /months?$/i
const wholeNumber = /^\d+$/
const leadingZeros = /^0+(?=\d)/
export const maxMonths = 120
const maxMonthsDigits = String(maxMonths).length
const radix = 10

export function readFrequency(answer) {
  const text = answer.replaceAll(ignoredCharacters, '').replace(typedUnit, '')

  if (text === '') {
    return { status: 'blank' }
  }
  if (!wholeNumber.test(text)) {
    return { status: 'invalid' }
  }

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
