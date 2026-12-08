import Joi from 'joi'

import { errorTable } from '#/server/common/helpers/catalogue-api/errors.js'
import { maxReferenceCodeLength } from '#/server/common/helpers/catalogue-api/path-patterns.js'
import { searchFilters } from '#/server/common/helpers/data-assets/search-filters.js'

/**
 * Reads the search page's address (UI-PAGES.md section 4.2). Every parameter
 * is checked against an allow-list: what isn't allowed is ignored, never sent
 * on, and never an error, except a page number, which sends the user back to
 * page 1.
 */

const maxSearchWordsLength = 100
// A page number: a whole number from 1, of at most 6 digits and no leading 0
const pagePattern = /^[1-9]\d{0,5}$/
const whitespace = /\s+/g
// A filter's values are repeated parameters (the checkboxes). 100 is more than
// any list has, and the values after the first 100 are dropped, not refused
const maxRepeatedValues = 100
// A code is at most 50 characters, and an ID (36) is shorter
const maxFilterValueLength = maxReferenceCodeLength

export const searchTermsTooLongMessage =
  errorTable.SEARCH_TERMS_TOO_LONG.message

const text = Joi.string().allow('')
const textOrRepeatedText = Joi.alternatives().try(text, Joi.array().items(text))

/**
 * For the route's `validate.query`. It checks only the shape (text, or text
 * repeated); the values are checked by readSearchQuery. Other parameters are
 * let through, and ignored.
 */
export const searchQuerySchema = Joi.object({
  q: textOrRepeatedText,
  ...Object.fromEntries(
    searchFilters.map(({ parameter }) => [parameter, textOrRepeatedText])
  ),
  page: textOrRepeatedText
}).unknown(true)

/**
 * The search words: trimmed, runs of spaces made single, and in Unicode NFC
 * so the same letters count the same. Words given more than once are no
 * search words, as the prototype tested.
 */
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

/**
 * @param {Record<string, unknown>} query - the request's query
 * @returns {{
 *   searchWords: string,
 *   searchWordsError: string|null,
 *   selected: Record<string, string[]>,
 *   page: number,
 *   hasValidPage: boolean
 * }}
 */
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
