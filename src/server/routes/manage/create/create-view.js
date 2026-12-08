import {
  formPageOf,
  radiosFieldView,
  textFieldView
} from '#/server/common/helpers/forms/field-view.js'
import { createAddress, manageAddress } from '../manage-paths.js'
import { createFields } from './create-fields.js'

/**
 * What the page that creates a data asset shows (UI-PAGES.md section 5.2): a
 * caption, the page's own heading, and the 3 related questions, each with its
 * own label. The organisation radios list every organisation (UD24).
 */

const heading = 'What is the data asset?'

function organisationItems(organisations, chosen) {
  return organisations.map(({ id, name }) => ({
    value: id,
    text: name,
    checked: chosen === id
  }))
}

function fieldView(field, { values, fieldErrors, organisations }) {
  const context = { values, fieldErrors, isPageHeading: false }

  if (field.control === 'radios') {
    return radiosFieldView(
      field,
      organisationItems(organisations, values[field.id]),
      context
    )
  }

  const view = textFieldView(field, context)
  return field.classes
    ? { ...view, params: { ...view.params, classes: field.classes } }
    : view
}

/**
 * @param {object} options
 * @param {Record<string, string>} options.values - the answers to show
 * @param {{ errorSummary: object[], fieldErrors: Record<string, { text: string }> }|null} options.formErrors
 * @param {{ id: string, name: string }[]} options.organisations - every
 * organisation
 */
export function buildCreateView({ values, formErrors, organisations }) {
  const context = {
    values,
    fieldErrors: formErrors?.fieldErrors ?? {},
    organisations
  }

  return {
    pageTitle: heading,
    heading,
    caption: 'Create a data asset',
    backHref: manageAddress,
    backText: 'Your data assets',
    formAction: createAddress,
    submitText: 'Create data asset',
    ...formPageOf(
      createFields.map((field) => fieldView(field, context)),
      formErrors
    )
  }
}
