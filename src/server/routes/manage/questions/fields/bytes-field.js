import Joi from 'joi'

import { textFieldView } from '#/server/common/helpers/forms/field-view.js'
import { formField } from '#/server/common/helpers/forms/form-checks.js'

/**
 * The size of a distribution, a whole number of bytes (UI-PAGES.md sections 1
 * and 5.7). Before checking it, the UI ignores spaces, commas and a typed
 * "byte" or "bytes" (the Text input guidance): "2,500 000" and "10 bytes" are
 * 2500000 and 10. A blank answer is sent as `null`, which removes it.
 *
 * A number over the most the API holds (the largest whole number a JSON number
 * keeps exactly) is refused here, and never sent. A negative number is refused
 * with the API's own words for `NEGATIVE_BYTE_SIZE`, and so is anything that is
 * not a whole number.
 */

const ignoredCharacters = /[\s,]/g
const typedUnit = /bytes?$/i
const negativeNumber = /^-\d+$/
const wholeNumber = /^\d+$/
const leadingZeros = /^0+(?=\d)/
// The most the API allows: a whole number a JSON number can keep exactly
export const maxBytes = Number.MAX_SAFE_INTEGER
const maxBytesDigits = String(maxBytes).length
const radix = 10

/**
 * @param {string} answer - what the user typed
 * @returns {{ status: 'blank' } | { status: 'valid', bytes: number } | { status: 'negative' } | { status: 'tooBig' } | { status: 'invalid' }}
 */
export function readBytes(answer) {
  const text = answer.replaceAll(ignoredCharacters, '').replace(typedUnit, '')

  if (text === '') {
    return { status: 'blank' }
  }
  if (negativeNumber.test(text)) {
    return { status: 'negative' }
  }
  if (!wholeNumber.test(text)) {
    return { status: 'invalid' }
  }

  // Compared by length first, so a very long number is never made a number
  const significant = text.replace(leadingZeros, '')
  if (significant.length > maxBytesDigits) {
    return { status: 'tooBig' }
  }

  const bytes = Number.parseInt(significant, radix)
  return bytes > maxBytes ? { status: 'tooBig' } : { status: 'valid', bytes }
}

export function bytesText(bytes) {
  return `${bytes.toLocaleString('en-GB')} ${bytes === 1 ? 'byte' : 'bytes'}`
}

/** The words of each way an answer can be wrong, by the outcome's status */
const messageKeys = {
  invalid: 'NOT_A_WHOLE_NUMBER',
  negative: 'NEGATIVE_BYTE_SIZE',
  tooBig: 'TOO_BIG'
}

export const bytesField = {
  formRule: (field) => ({ [field.id]: formField }),

  values: (field, { data }) => {
    const bytes = data.attributes[field.member]
    return { [field.id]: Number.isInteger(bytes) ? String(bytes) : '' }
  },

  read: (field, values) => values[field.id] ?? '',

  // Always gives the number as text, empty for none, or throws the words of
  // the problem, which the `any.custom` message shows as they are
  rule: (field) =>
    Joi.any()
      .custom((answer) => {
        const outcome = readBytes(answer)

        if (Object.hasOwn(messageKeys, outcome.status)) {
          throw new Error(field.messages[messageKeys[outcome.status]])
        }
        return outcome.status === 'valid' ? String(outcome.bytes) : ''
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
    const outcome = readBytes(values[field.id] ?? '')
    return outcome.status === 'valid' ? String(outcome.bytes) : ''
  },

  describe(field, { values }) {
    const outcome = readBytes(values[field.id] ?? '')
    return {
      label: outcome.status === 'valid' ? bytesText(outcome.bytes) : undefined
    }
  },

  pointers: (field) => [`/data/attributes/${field.member}`]
}
