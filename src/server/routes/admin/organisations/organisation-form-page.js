import { buildFormFields } from './organisation-form-view.js'

/**
 * The parts of an organisation form page that the add page and the change
 * pages share (UI-PAGES.md section 6.2): the components, and the error
 * summary above them.
 * @param {object} options
 * @param {string[]} options.fieldIds - the questions to ask, in order
 * @param {Record<string, string>} options.values - the answers to show
 * @param {{ errorSummary: object[], fieldErrors: object, summaryTitle?: string }|null} options.formErrors
 * @param {{ types: object[], organisations: object[] }} options.choices
 * @param {boolean} options.isPageHeading - whether the one question is the
 * page's heading
 */
export function buildFormPage({
  fieldIds,
  values,
  formErrors,
  choices,
  isPageHeading
}) {
  return {
    fields: buildFormFields({
      fieldIds,
      values,
      fieldErrors: formErrors?.fieldErrors,
      choices,
      isPageHeading
    }),
    errorSummary: formErrors?.errorSummary ?? [],
    errorSummaryTitle: formErrors?.summaryTitle,
    hasErrors: formErrors !== null && formErrors !== undefined
  }
}
