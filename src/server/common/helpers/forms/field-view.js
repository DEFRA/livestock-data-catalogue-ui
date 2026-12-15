const breakLongWords = 'govuk-!-text-break-word'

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
const boxMacros = {
  characterCount: 'characterCount',
  textarea: 'textarea',
  text: 'input'
}

function textOf(field, isPageHeading) {
  return isPageHeading ? field.question : field.label
}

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
            classes: [error.classes, breakLongWords].filter(Boolean).join(' ')
          }
        }
      : {})
  }
}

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

export function formPageOf(fields, formErrors) {
  return {
    fields,
    errorSummary: formErrors?.errorSummary ?? [],
    errorSummaryTitle: formErrors?.summaryTitle,
    hasErrors: formErrors !== null && formErrors !== undefined
  }
}
