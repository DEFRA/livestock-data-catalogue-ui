import { noParent, organisationFields } from './organisation-fields.js'

/**
 * Builds the GOV.UK components of the organisation forms (UI-PAGES.md section
 * 6.2) as parameters, for the `appAdminField` macro to draw. The add page asks
 * every question with its label; a change page asks one, as the page's own
 * heading, with the user's answer kept.
 */

const headingSizes = {
  label: { page: 'govuk-label--l', form: 'govuk-label--m' },
  legend: {
    page: 'govuk-fieldset__legend--l',
    form: 'govuk-fieldset__legend--m'
  }
}

function textOf(field, isPageHeading) {
  return isPageHeading ? field.question : field.label
}

function sizeOf(sizes, isPageHeading) {
  return isPageHeading ? sizes.page : sizes.form
}

function commonParams(field, { fieldErrors }) {
  return {
    ...(field.hint ? { hint: { text: field.hint } } : {}),
    ...(fieldErrors[field.id] ? { errorMessage: fieldErrors[field.id] } : {})
  }
}

function labelParams(field, isPageHeading) {
  return {
    text: textOf(field, isPageHeading),
    classes: sizeOf(headingSizes.label, isPageHeading),
    isPageHeading
  }
}

function textField(field, context) {
  return {
    macro: field.control === 'characterCount' ? 'characterCount' : 'input',
    params: {
      id: field.id,
      name: field.id,
      value: context.values[field.id],
      label: labelParams(field, context.isPageHeading),
      // Only an acronym or an address is never a word to check
      ...(field.hasSpellcheck === false ? { spellcheck: false } : {}),
      ...(field.control === 'characterCount'
        ? { maxlength: field.maxLength, rows: 5 }
        : {}),
      ...commonParams(field, context)
    }
  }
}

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

function radiosField(field, context) {
  return {
    macro: 'radios',
    params: {
      idPrefix: field.id,
      name: field.id,
      fieldset: {
        legend: {
          text: textOf(field, context.isPageHeading),
          classes: sizeOf(headingSizes.legend, context.isPageHeading),
          isPageHeading: context.isPageHeading
        }
      },
      items: radioItems(field, context),
      ...commonParams(field, context)
    }
  }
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
        ? radiosField(field, context)
        : textField(field, context)
    )
}
