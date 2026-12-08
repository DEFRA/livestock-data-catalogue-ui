import {
  radiosFieldView,
  textFieldView
} from '#/server/common/helpers/forms/field-view.js'
import { noParent, organisationFields } from './organisation-fields.js'

/**
 * Builds the GOV.UK components of the organisation forms (UI-PAGES.md section
 * 6.2) as parameters, for the `appFormField` macro to draw. The add page asks
 * every question with its label; a change page asks one, as the page's own
 * heading, with the user's answer kept.
 */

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

/**
 * @param {object} options
 * @param {string[]} options.fieldIds - the fields to ask, in order
 * @param {Record<string, string>} options.values - the answers to show
 * @param {Record<string, { text: string }>} [options.fieldErrors]
 * @param {{ types: object[], organisations: object[] }} options.choices
 * @param {boolean} options.isPageHeading - whether the one question is the
 * page's heading, as on a change page
 * @returns {{ macro: string, params: object }[]}
 */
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
