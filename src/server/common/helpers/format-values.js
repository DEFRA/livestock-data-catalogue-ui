import { format, isValid, parseISO } from 'date-fns'

/**
 * Values the catalogue pages show, written as UI-PAGES.md section 1 says:
 * dates as "25 November 2026", sizes as "2.5 MB", and only `https` addresses
 * as links.
 */

const calendarDatePattern = /^\d{4}-\d{2}-\d{2}$/
const dateFormat = 'd MMMM yyyy'
const kilobyte = 1000
const megabyte = kilobyte * kilobyte
const gigabyte = megabyte * kilobyte
const byteUnits = [
  [gigabyte, 'GB'],
  [megabyte, 'MB'],
  [kilobyte, 'KB']
]
const oneDecimalPlace = new Intl.NumberFormat('en-GB', {
  maximumFractionDigits: 1
})
const ellipsis = '…'
const httpsPrefix = 'https://'
// The authority of an address ends at the first of these
const authorityEnd = /[/?#]/

/**
 * A date from the API, as the pages show it.
 * @param {unknown} date - such as 2026-11-25
 * @returns {string|undefined} "25 November 2026", or nothing when it isn't a
 * real date, so the page leaves the row out instead of failing
 */
export function formatCalendarDate(date) {
  if (typeof date !== 'string' || !calendarDatePattern.test(date)) {
    return undefined
  }

  const parsed = parseISO(date)
  return isValid(parsed) ? format(parsed, dateFormat) : undefined
}

/**
 * A size in bytes, in decimal units ("2.5 MB"), as the prototype showed it.
 * @param {unknown} bytes
 * @returns {string|undefined} nothing when it isn't a whole number of bytes
 */
export function formatByteSize(bytes) {
  if (typeof bytes !== 'number' || !Number.isInteger(bytes) || bytes < 0) {
    return undefined
  }

  const [size, unit] = byteUnits.find(([unitSize]) => bytes >= unitSize) ?? [
    1,
    'bytes'
  ]
  return `${oneDecimalPlace.format(bytes / size)} ${unit}`
}

/**
 * Only `https` addresses become links (UD19), so data can never make a
 * `javascript:` or other unsafe link, and an `http` address or a broker
 * reference shows as text. An address with a user name or password, or an `@`
 * before the host, is refused too: a link such as
 * `https://example.gov.uk@other.example` would look like one place and go to
 * another, and a link with a password in it is never one to offer.
 * @param {unknown} address
 * @returns {boolean}
 */
export function isHttpsAddress(address) {
  if (typeof address !== 'string' || !address.startsWith(httpsPrefix)) {
    return false
  }

  const url = URL.parse(address)
  const authority = address.slice(httpsPrefix.length).split(authorityEnd, 1)[0]
  return (
    url !== null &&
    url.username === '' &&
    url.password === '' &&
    !authority.includes('@')
  )
}

/**
 * The start of a text, for a list of results. It is cut at a word where it
 * can be, and never in the middle of a character.
 * @param {unknown} text
 * @param {number} maxLength - in characters
 * @returns {string}
 */
export function truncateText(text, maxLength) {
  const characters = Array.from(typeof text === 'string' ? text : '')
  if (characters.length <= maxLength) {
    return characters.join('')
  }

  const cut = characters.slice(0, maxLength).join('')
  const lastSpace = cut.lastIndexOf(' ')
  return `${(lastSpace > 0 ? cut.slice(0, lastSpace) : cut).trimEnd()}${ellipsis}`
}

/**
 * A text with its first letter in capitals, for a sentence made from a phrase.
 * @param {string} text
 * @returns {string}
 */
export function capitalised(text) {
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}`
}
