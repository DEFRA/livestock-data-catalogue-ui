import {
  formPageOf,
  radiosFieldView,
  textFieldView
} from '#/server/common/helpers/forms/field-view.js'
import { deliveryGroupFields } from './delivery-group-fields.js'

function organisationItems(organisations, chosen) {
  return organisations.map(({ id, name }) => ({
    value: id,
    text: name,
    checked: chosen === id
  }))
}

export function buildFormPage({
  fieldIds,
  values,
  formErrors,
  organisations,
  isPageHeading
}) {
  const context = {
    values,
    fieldErrors: formErrors?.fieldErrors ?? {},
    isPageHeading
  }
  const fields = deliveryGroupFields
    .filter(({ id }) => fieldIds.includes(id))
    .map((field) =>
      field.control === 'radios'
        ? radiosFieldView(
            field,
            organisationItems(organisations, values[field.id]),
            context
          )
        : textFieldView(field, context)
    )

  return formPageOf(fields, formErrors)
}
