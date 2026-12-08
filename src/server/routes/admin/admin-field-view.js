/**
 * Builds the GOV.UK components of the administration forms as parameters, for
 * the `appAdminField` macro to draw (UI-PAGES.md section 6). Each page keeps
 * its own questions, words and choices; this is only how a question becomes a
 * component, so every administration form looks and behaves the same.
 *
 * A question (a "field") has an `id` (the form field's name and the element's
 * ID), a `label` for a page with several questions, a `question` for a page
 * that asks only one, an optional `hint`, a `control` ('text' or
 * 'characterCount', which also has a `maxLength`) and `hasSpellcheck: false`
 * for an acronym or an address.
 */

const headingSizes = {
  label: { page: 'govuk-label--l', form: 'govuk-label--m' },
  legend: {
    page: 'govuk-fieldset__legend--l',
    form: 'govuk-fieldset__legend--m'
  }
}

const characterCountRows = 5

function textOf(field, isPageHeading) {
  return isPageHeading ? field.question : field.label
}

function sizeOf(sizes, isPageHeading) {
  return isPageHeading ? sizes.page : sizes.form
}

function commonParams(field, fieldErrors) {
  return {
    ...(field.hint ? { hint: { text: field.hint } } : {}),
    ...(fieldErrors[field.id] ? { errorMessage: fieldErrors[field.id] } : {})
  }
}

/**
 * A question answered in a box: a text input or a character count.
 * @param {object} field
 * @param {object} context
 * @param {Record<string, string>} context.values - the answers to show
 * @param {Record<string, { text: string }>} context.fieldErrors
 * @param {boolean} context.isPageHeading - whether the question is the page's
 * own heading, as on a change page
 * @returns {{ macro: string, params: object }}
 */
export function textFieldView(field, { values, fieldErrors, isPageHeading }) {
  const isCharacterCount = field.control === 'characterCount'

  return {
    macro: isCharacterCount ? 'characterCount' : 'input',
    params: {
      id: field.id,
      name: field.id,
      value: values[field.id],
      label: {
        text: textOf(field, isPageHeading),
        classes: sizeOf(headingSizes.label, isPageHeading),
        isPageHeading
      },
      ...(field.hasSpellcheck === false ? { spellcheck: false } : {}),
      ...(isCharacterCount
        ? { maxlength: field.maxLength, rows: characterCountRows }
        : {}),
      ...commonParams(field, fieldErrors)
    }
  }
}

/**
 * A question answered by choosing one of the radios the page offers.
 * @param {object} field
 * @param {object[]} items - the radios, as the GOV.UK macro takes them
 * @param {object} context
 * @param {Record<string, { text: string }>} context.fieldErrors
 * @param {boolean} context.isPageHeading
 * @returns {{ macro: string, params: object }}
 */
export function radiosFieldView(field, items, { fieldErrors, isPageHeading }) {
  return {
    macro: 'radios',
    params: {
      idPrefix: field.id,
      name: field.id,
      fieldset: {
        legend: {
          text: textOf(field, isPageHeading),
          classes: sizeOf(headingSizes.legend, isPageHeading),
          isPageHeading
        }
      },
      items,
      ...commonParams(field, fieldErrors)
    }
  }
}

/**
 * The parts of a form page that every administration form shares: the
 * components, and the error summary above them.
 * @param {{ macro: string, params: object }[]} fields
 * @param {{ errorSummary: object[], fieldErrors: object, summaryTitle?: string }|null} formErrors
 */
export function formPageOf(fields, formErrors) {
  return {
    fields,
    errorSummary: formErrors?.errorSummary ?? [],
    errorSummaryTitle: formErrors?.summaryTitle,
    hasErrors: formErrors !== null && formErrors !== undefined
  }
}
