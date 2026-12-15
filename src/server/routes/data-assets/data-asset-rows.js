import {
  formatCalendarDate,
  isHttpsAddress
} from '#/server/common/helpers/format-values.js'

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

export function addressRow(key, address) {
  return isHttpsAddress(address)
    ? linkRow(key, address, address)
    : textRow(key, address)
}

export function nameIn(list, code) {
  return list.get(code)?.name
}

export function compact(rows) {
  return rows.filter((row) => row !== null)
}
