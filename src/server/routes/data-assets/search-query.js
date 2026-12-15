import Joi from 'joi'

import { errorTable } from '#/server/common/helpers/catalogue-api/errors.js'
import { maxReferenceCodeLength } from '#/server/common/helpers/catalogue-api/path-patterns.js'
import { searchFilters } from '#/server/common/helpers/data-assets/search-filters.js'

const maxSearchWordsLength = 100
const pagePattern = /^[1-9]\d{0,5}$/
const whitespace = /\s+/g
const maxRepeatedValues = 100
const maxFilterValueLength = maxReferenceCodeLength

export const searchTermsTooLongMessage =
  errorTable.SEARCH_TERMS_TOO_LONG.message

const text = Joi.string().allow('')
const textOrRepeatedText = Joi.alternatives().try(text, Joi.array().items(text))

export const searchQuerySchema = Joi.object({
  q: textOrRepeatedText,
  ...Object.fromEntries(
    searchFilters.map(({ parameter }) => [parameter, textOrRepeatedText])
  ),
  page: textOrRepeatedText
}).unknown(true)

function readSearchWords(value) {
  return typeof value === 'string'
    ? value.normalize('NFC').replaceAll(whitespace, ' ').trim()
    : ''
}

function readFilterValues(value, pattern) {
  const values = [value]
    .flat()
    .slice(0, maxRepeatedValues)
    .filter(
      (entry) =>
        typeof entry === 'string' &&
        entry.length <= maxFilterValueLength &&
        pattern.test(entry)
    )
  return [...new Set(values)]
}

function readPage(value) {
  if (value === undefined) {
    return { page: 1, hasValidPage: true }
  }

  return typeof value === 'string' && pagePattern.test(value)
    ? { page: Number(value), hasValidPage: true }
    : { page: 1, hasValidPage: false }
}

export function readSearchQuery(query) {
  const searchWords = readSearchWords(query.q)
  const isTooLong = Array.from(searchWords).length > maxSearchWordsLength

  return {
    searchWords,
    searchWordsError: isTooLong ? searchTermsTooLongMessage : null,
    selected: Object.fromEntries(
      searchFilters.map(({ parameter, pattern }) => [
        parameter,
        readFilterValues(query[parameter], pattern)
      ])
    ),
    ...readPage(query.page)
  }
}
