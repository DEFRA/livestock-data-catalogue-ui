import { CatalogueApiError, errorKinds, errorTable } from './errors.js'

/**
 * Turns the field errors of an API error into GOV.UK error messages (UD7,
 * UI-PAGES.md section 3): the error summary's items and an error message for
 * each field. A page asks for the errors it expects, and rethrows the error
 * when this gives `null`, so a code nobody planned for shows the problem page
 * and is logged as a UI defect, never a made-up message.
 */

const placeholderPattern = /\{(\w{1,32})\}/g
const unresolvedPlaceholder = /\{\w{1,32}\}/

/**
 * @typedef {object} FormField
 * @property {string} id - the field's id, which the summary links to
 * @property {Record<string, string>} [messages] - words for a code on this
 * field, which replace the table's. A message can have {placeholders}
 * @property {Record<string, string|number>} [values] - what the placeholders
 * stand for, such as a date name or a limit
 */

function fillIn(template, values = {}) {
  const message = template.replaceAll(placeholderPattern, (match, name) =>
    Object.hasOwn(values, name) ? String(values[name]) : match
  )
  return unresolvedPlaceholder.test(message) ? null : message
}

function messageFor(error, field) {
  const own = field.messages?.[error.code]
  if (own !== undefined) {
    return fillIn(own, field.values)
  }

  const entry = Object.hasOwn(errorTable, error.code)
    ? errorTable[error.code]
    : null
  return entry?.kind === errorKinds.field && entry.message
    ? fillIn(entry.message, field.values)
    : null
}

/**
 * @param {unknown} error - what the client threw
 * @param {Record<string, FormField>} fields - the page's fields, by the
 * `source.pointer` the API gives (or the query parameter's name)
 * @returns {{ errorSummary: { text: string, href: string }[], fieldErrors: Record<string, { text: string }> } | null}
 * null when the error isn't a CatalogueApiError, or any of its errors isn't
 * one this page can show against a field
 */
export function formErrorsFrom(error, fields) {
  if (!(error instanceof CatalogueApiError) || error.errors.length === 0) {
    return null
  }

  const errorSummary = []
  const fieldErrors = {}

  for (const apiError of error.errors) {
    const key = apiError.pointer ?? apiError.parameter
    const field =
      key !== undefined && Object.hasOwn(fields, key) ? fields[key] : null
    const text = field ? messageFor(apiError, field) : null
    if (text === null) {
      return null
    }

    // One message for each field: the first error is the one to fix first
    if (!Object.hasOwn(fieldErrors, field.id)) {
      fieldErrors[field.id] = { text }
      errorSummary.push({ text, href: `#${field.id}` })
    }
  }

  return { errorSummary, fieldErrors }
}
