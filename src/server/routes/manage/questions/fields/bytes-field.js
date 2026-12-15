import Joi from 'joi'

import { textFieldView } from '#/server/common/helpers/forms/field-view.js'
import { formField } from '#/server/common/helpers/forms/form-checks.js'

const ignoredCharacters = /[\s,]/g
const typedUnit = /bytes?$/i
const negativeNumber = /^-\d+$/
const wholeNumber = /^\d+$/
const leadingZeros = /^0+(?=\d)/
export const maxBytes = Number.MAX_SAFE_INTEGER
const maxBytesDigits = String(maxBytes).length
const radix = 10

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
