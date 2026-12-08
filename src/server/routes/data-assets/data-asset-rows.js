import {
  formatCalendarDate,
  isHttpsAddress
} from '#/server/common/helpers/format-values.js'

/**
 * Rows for a page's summary lists (UI-PAGES.md section 4.3). A row with no
 * value is `null`, so `compact` leaves it out: the page shows no empty rows.
 * A row has a `key` and a `kind` that the `appSummaryValue` macro reads:
 * - `text`: a `text`
 * - `items`: a list of `{ text, lang? }` (`lang` for text in another language)
 * - `link`: an `href` and `text`
 * - `people`: a list of people, from data-asset-people.js
 * - `source`: a `text` and the `source` it comes from
 */

function hasText(value) {
  return typeof value === 'string' && value.trim() !== ''
}

export function textRow(key, text) {
  return hasText(text) ? { key, kind: 'text', text } : null
}

export function dateRow(key, date) {
  return textRow(key, formatCalendarDate(date))
}

export function itemsRow(key, items) {
  return items.length > 0 ? { key, kind: 'items', items } : null
}

export function linkRow(key, href, text) {
  return hasText(text) ? { key, kind: 'link', href, text } : null
}

export function sourceRow(key, text, source) {
  return hasText(text) ? { key, kind: 'source', text, source } : null
}

/**
 * An address. Only an `https` address becomes a link (UD19); an `http` address,
 * a broker reference or anything else shows as text.
 */
export function addressRow(key, address) {
  return isHttpsAddress(address)
    ? linkRow(key, address, address)
    : textRow(key, address)
}

/**
 * The name of a code or ID in a list, or nothing when the list has no such
 * value: a page never shows a code in place of a name.
 * @param {Map<string, { name?: string }>} list
 * @param {string|null} code
 * @returns {string|undefined}
 */
export function nameIn(list, code) {
  return list.get(code)?.name
}

export function compact(rows) {
  return rows.filter((row) => row !== null)
}
