import {
  radiosFieldView,
  textFieldView
} from '#/server/common/helpers/forms/field-view.js'
import { noParent, organisationFields } from './organisation-fields.js'

function radioItems(field, { values, choices }) {
  const chosen = values[field.id]

  if (field.id === 'organisationType') {
    return choices.types.map(({ id, name }) => ({
      value: id,
      text: name,
      checked: chosen === id
    }))
  }

  return [
    ...choices.organisations.map(({ id, name }) => ({
      value: id,
      text: name,
      checked: chosen === id
    })),
    { divider: 'or' },
    { value: noParent, text: 'None', checked: chosen === noParent }
  ]
}

export function buildFormFields({
  fieldIds,
  values,
  fieldErrors = {},
  choices,
  isPageHeading
}) {
  const context = { values, fieldErrors, choices, isPageHeading }

  return organisationFields
    .filter(({ id }) => fieldIds.includes(id))
    .map((field) =>
      field.control === 'radios'
        ? radiosFieldView(field, radioItems(field, context), context)
        : textFieldView(field, context)
    )
}
