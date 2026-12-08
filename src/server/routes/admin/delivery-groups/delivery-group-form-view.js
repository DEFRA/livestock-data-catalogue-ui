import {
  formPageOf,
  radiosFieldView,
  textFieldView
} from '#/server/common/helpers/forms/field-view.js'
import { deliveryGroupFields } from './delivery-group-fields.js'

/**
 * Builds the GOV.UK components of the delivery group forms (UI-PAGES.md
 * section 6.3) as parameters, for the `appFormField` macro to draw. The add
 * page asks every question with its label; a change page asks one, as the
 * page's own heading, with the user's answer kept.
 */

/**
 * The organisation radios: every organisation, and no "None", because a
 * delivery group is always in one.
 */
function organisationItems(organisations, chosen) {
  return organisations.map(({ id, name }) => ({
    value: id,
    text: name,
    checked: chosen === id
  }))
}

/**
 * @param {object} options
 * @param {string[]} options.fieldIds - the questions to ask, in order
 * @param {Record<string, string>} options.values - the answers to show
 * @param {{ errorSummary: object[], fieldErrors: object, summaryTitle?: string }|null} options.formErrors
 * @param {{ id: string, name: string }[]} options.organisations - the radios
 * @param {boolean} options.isPageHeading - whether the one question is the
 * page's heading, as on a change page
 */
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
