import Joi from 'joi'

import { dateFieldView } from '#/server/common/helpers/forms/field-view.js'
import { formField } from '#/server/common/helpers/forms/form-checks.js'
import { formatCalendarDate } from '#/server/common/helpers/format-values.js'
import { boxesOf, dateParts, readDate } from './date-answer.js'

const boxName = (field, part) => `${field.id}-${part}`

function boxesIn(field, values) {
  return Object.fromEntries(
    dateParts.map((part) => [part, values[boxName(field, part)] ?? ''])
  )
}

export const dateField = {
  formRule: (field) =>
    Object.fromEntries(
      dateParts.map((part) => [boxName(field, part), formField])
    ),

  values: (field, { data }) =>
    Object.fromEntries(
      Object.entries(boxesOf(data.attributes[field.member])).map(
        ([part, value]) => [boxName(field, part), value]
      )
    ),

  read: boxesIn,

  rule: (field) =>
    Joi.any()
      .custom((boxes) => {
        const outcome = readDate(boxes, field.dateName)

        if (outcome.status === 'invalid') {
          throw new Error(outcome.message)
        }
        if (outcome.status === 'blank' && field.isRequired) {
          throw new Error(`Enter ${field.dateName}`)
        }
        return outcome.status === 'valid' ? outcome.iso : ''
      })
      .messages({ 'any.custom': '{{#error.message}}' })
      .required(),

  document: (field, value) => ({
    attributes: { [field.member]: value === '' ? null : value }
  }),

  view(field, { values, fieldErrors, isPageHeading }) {
    const outcome = readDate(boxesIn(field, values), field.dateName)
    const errorBoxes = outcome.status === 'invalid' ? outcome.boxes : dateParts

    return dateFieldView(field, {
      values,
      fieldErrors,
      isPageHeading,
      errorBoxes
    })
  },

  canonical(field, values) {
    const boxes = boxesIn(field, values)
    const outcome = readDate(boxes, field.dateName)

    if (outcome.status === 'valid') {
      return outcome.iso
    }
    return outcome.status === 'blank' ? '' : Object.values(boxes).join(' ')
  },

  describe(field, { values }) {
    const outcome = readDate(boxesIn(field, values), field.dateName)
    return { label: formatCalendarDate(outcome.iso) }
  },

  errorTarget(field, values) {
    const outcome = readDate(boxesIn(field, values), field.dateName)
    const [first] = outcome.status === 'invalid' ? outcome.boxes : dateParts
    return `#${boxName(field, first)}`
  },

  pointers: (field) => [`/data/attributes/${field.member}`]
}
