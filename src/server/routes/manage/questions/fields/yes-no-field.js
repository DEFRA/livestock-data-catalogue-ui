import Joi from 'joi'

import { radiosFieldView } from '#/server/common/helpers/forms/field-view.js'
import { formField } from '#/server/common/helpers/forms/form-checks.js'

export const yes = 'yes'
export const no = 'no'

const inlineRadios = 'govuk-radios--inline'

export const yesNoField = {
  formRule: (field) => ({ [field.id]: formField }),

  values: (field) => ({ [field.id]: '' }),

  read: (field, values) => values[field.id] ?? '',

  rule: (field) =>
    Joi.string().valid(yes, no).required().messages({
      'any.required': field.messages.REQUIRED,
      'any.only': field.messages.REQUIRED,
      'string.empty': field.messages.REQUIRED
    }),

  document: (field, value) => ({
    attributes: value === yes ? { [field.member]: true } : {}
  }),

  view(field, { values, fieldErrors, isPageHeading }) {
    const view = radiosFieldView(
      field,
      [
        { value: yes, text: 'Yes', checked: values[field.id] === yes },
        { value: no, text: 'No', checked: values[field.id] === no }
      ],
      { fieldErrors, isPageHeading }
    )

    return { ...view, params: { ...view.params, classes: inlineRadios } }
  },

  canonical: (field, values) => values[field.id] ?? '',

  describe: () => ({}),

  pointers: (field) => [`/data/attributes/${field.member}`]
}
