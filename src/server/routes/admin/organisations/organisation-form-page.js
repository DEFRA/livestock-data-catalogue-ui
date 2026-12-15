import { formPageOf } from '#/server/common/helpers/forms/field-view.js'
import { buildFormFields } from './organisation-form-view.js'

export function buildFormPage({
  fieldIds,
  values,
  formErrors,
  choices,
  isPageHeading
}) {
  return formPageOf(
    buildFormFields({
      fieldIds,
      values,
      fieldErrors: formErrors?.fieldErrors,
      choices,
      isPageHeading
    }),
    formErrors
  )
}
