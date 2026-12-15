import { CatalogueApiError, errorKinds, errorTable } from './errors.js'

const placeholderPattern = /\{(\w{1,32})\}/g
const unresolvedPlaceholder = /\{\w{1,32}\}/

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

    if (!Object.hasOwn(fieldErrors, field.id)) {
      fieldErrors[field.id] = { text }
      errorSummary.push({ text, href: `#${field.id}` })
    }
  }

  return { errorSummary, fieldErrors }
}
