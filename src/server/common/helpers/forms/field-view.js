/**
 * Builds the GOV.UK components of a form as parameters, for the
 * `appFormField` macro to draw (UI-PAGES.md sections 5 and 6). Each page keeps
 * its own questions, words and choices; this is only how a question becomes a
 * component, so every form, administration and manage, looks and behaves the
 * same.
 *
 * A question (a "field") has an `id` (the form field's name and the element's
 * ID), a `label` for a page with several questions, a `question` for a page
 * that asks only one, an optional `hint`, a `control` ('text', 'textarea' or
 * 'characterCount', which also has a `maxLength`), `hasSpellcheck: false`
 * for an acronym or an address, and, for a box, a width (`classes`), the
 * keyboard for numbers (`inputmode`), a `suffix` and the number of `rows`.
 */

/**
 * A message can have an address or a name in it that is one long word, which the
 * GOV.UK utility breaks at the edge of a narrow screen (WCAG 1.4.10).
 */
const breakLongWords = 'govuk-!-text-break-word'

/**
 * A question whose legend holds text that someone supplied, such as removing a
 * related resource by its address (a field says so with `hasUserText`), has it
 * in the page's heading. A legend is as wide as its longest word, which the
 * GOV.UK utility does not change (measured at 320 px: 1,066 px wide with it, and
 * 320 px with the service's own class, see components/_break-anywhere.scss). Any
 * other legend is words the service wrote, so it has neither.
 */
const breakAnywhere = 'app-break-anywhere'

const headingSizes = {
  label: { page: 'govuk-label--l', form: 'govuk-label--m' },
  legend: {
    page: 'govuk-fieldset__legend--l',
    form: 'govuk-fieldset__legend--m'
  }
}

const characterCountRows = 5
const dateWidths = { day: 2, month: 2, year: 4 }
const dateParts = Object.keys(dateWidths)
// How each control that is answered in a box is drawn
const boxMacros = {
  characterCount: 'characterCount',
  textarea: 'textarea',
  text: 'input'
}

function textOf(field, isPageHeading) {
  return isPageHeading ? field.question : field.label
}

/** The legend's size, and the class that breaks what someone supplied */
function legendClasses(field, isPageHeading) {
  return [
    sizeOf(headingSizes.legend, isPageHeading),
    ...(field.hasUserText ? [breakAnywhere] : [])
  ].join(' ')
}

function sizeOf(sizes, isPageHeading) {
  return isPageHeading ? sizes.page : sizes.form
}

function commonParams(field, fieldErrors) {
  const error = fieldErrors[field.id]

  return {
    ...(field.hint ? { hint: { text: field.hint } } : {}),
    ...(error
      ? {
          errorMessage: {
            ...error,
            // Keep any classes the message already has
            classes: [error.classes, breakLongWords].filter(Boolean).join(' ')
          }
        }
      : {})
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
  return {
    macro: boxMacros[field.control] ?? boxMacros.text,
    params: {
      id: field.id,
      name: field.id,
      value: values[field.id],
      label: {
        text: textOf(field, isPageHeading),
        classes: sizeOf(headingSizes.label, isPageHeading),
        isPageHeading
      },
      ...boxParams(field),
      ...commonParams(field, fieldErrors)
    }
  }
}

/**
 * What only some boxes have: a width, the keyboard for numbers, a suffix, a
 * character limit and the number of rows.
 */
function boxParams(field) {
  const isCharacterCount = field.control === 'characterCount'
  const rows = isCharacterCount ? characterCountRows : field.rows

  return {
    ...(field.hasSpellcheck === false ? { spellcheck: false } : {}),
    ...(field.classes ? { classes: field.classes } : {}),
    ...(field.inputmode ? { inputmode: field.inputmode } : {}),
    ...(field.suffix ? { suffix: { text: field.suffix } } : {}),
    ...(isCharacterCount ? { maxlength: field.maxLength } : {}),
    ...(rows ? { rows } : {})
  }
}

/**
 * A question answered by ticking any of the boxes the page offers.
 * @param {object} field
 * @param {object[]} items - the checkboxes, as the GOV.UK macro takes them
 * @param {object} context
 * @param {Record<string, { text: string }>} context.fieldErrors
 * @param {boolean} context.isPageHeading
 * @returns {{ macro: string, params: object }}
 */
export function checkboxesFieldView(
  field,
  items,
  { fieldErrors, isPageHeading }
) {
  return {
    macro: 'checkboxes',
    params: {
      idPrefix: field.id,
      name: field.id,
      fieldset: {
        legend: {
          text: textOf(field, isPageHeading),
          classes: legendClasses(field, isPageHeading),
          isPageHeading
        }
      },
      items,
      ...commonParams(field, fieldErrors)
    }
  }
}

/**
 * A date, answered in 3 boxes (the GOV.UK Date input). The boxes are named
 * `[id]-day`, `[id]-month` and `[id]-year`, and the box that has the problem
 * is marked, or every box when the date as a whole has.
 * @param {object} field
 * @param {object} context
 * @param {Record<string, string>} context.values - the answers to show, by
 * the boxes' names
 * @param {Record<string, { text: string }>} context.fieldErrors
 * @param {boolean} context.isPageHeading
 * @param {string[]} context.errorBoxes - the boxes to mark when the field has
 * an error: `day`, `month` and `year`
 * @returns {{ macro: string, params: object }}
 */
export function dateFieldView(
  field,
  { values, fieldErrors, isPageHeading, errorBoxes }
) {
  const hasError = Boolean(fieldErrors[field.id])

  return {
    macro: 'dateInput',
    params: {
      id: field.id,
      namePrefix: field.id,
      fieldset: {
        legend: {
          text: textOf(field, isPageHeading),
          classes: legendClasses(field, isPageHeading),
          isPageHeading
        }
      },
      items: dateParts.map((part) => ({
        name: part,
        value: values[`${field.id}-${part}`],
        classes: [
          `govuk-input--width-${dateWidths[part]}`,
          ...(hasError && errorBoxes.includes(part)
            ? ['govuk-input--error']
            : [])
        ].join(' ')
      })),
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
          classes: legendClasses(field, isPageHeading),
          isPageHeading
        }
      },
      items,
      ...commonParams(field, fieldErrors)
    }
  }
}

/**
 * The parts of a form page that every form shares: the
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
