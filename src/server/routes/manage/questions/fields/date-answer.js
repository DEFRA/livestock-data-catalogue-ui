/**
 * Reads a date typed in 3 boxes, as the GOV.UK Date input pattern asks
 * (UI-PAGES.md section 1): the month can be a number or a name ("11",
 * "Nov" or "November"), and each problem has its own message and marks the
 * boxes that have it. The API's calendar dates are `2026-11-25`.
 */

export const dateParts = ['day', 'month', 'year']

const monthNames = [
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december'
]
const minMonthNameLength = 3
const maxDayDigits = 2
const maxDay = 31
const maxMonth = monthNames.length
const yearDigits = 4
// A date before this is a typing slip, not the creation of a data asset
const minYear = 1000
const isoPartDigits = 2
const radix = 10
const digitsPattern = /^\d+$/
const isoDatePattern = /^(\d{4})-(\d{2})-(\d{2})$/

/**
 * @typedef {{ status: 'blank' }
 * | { status: 'valid', iso: string }
 * | { status: 'invalid', message: string, boxes: string[] }} DateOutcome
 */

function capitalised(text) {
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}`
}

/** A whole number of at most `maxDigits` digits in a range, or NaN */
function numberBetween(text, { min, max, maxDigits }) {
  const number =
    digitsPattern.test(text) && text.length <= maxDigits
      ? Number.parseInt(text, radix)
      : Number.NaN
  return number >= min && number <= max ? number : Number.NaN
}

function monthNumber(text) {
  const asNumber = numberBetween(text, {
    min: 1,
    max: maxMonth,
    maxDigits: maxDayDigits
  })
  if (!Number.isNaN(asNumber)) {
    return asNumber
  }

  const name = text.toLowerCase()
  const index =
    name.length >= minMonthNameLength
      ? monthNames.findIndex((month) => month.startsWith(name))
      : -1
  return index === -1 ? Number.NaN : index + 1
}

function isCalendarDate({ day, month, year }) {
  const date = new Date(Date.UTC(year, month - 1, day))

  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  )
}

function invalid(message, boxes) {
  return { status: 'invalid', message, boxes }
}

function toIso({ day, month, year }) {
  const pad = (number) => String(number).padStart(isoPartDigits, '0')
  return `${year}-${pad(month)}-${pad(day)}`
}

/**
 * The boxes that can't be part of a real date on their own, or all of them
 * when each is fine but the date isn't (31 April).
 */
function boxesAtFault(numbers) {
  const alone = dateParts.filter((part) => Number.isNaN(numbers[part]))
  return alone.length > 0 ? alone : dateParts
}

/**
 * @param {Record<string, string>} boxes - what was typed, by `day`, `month`
 * and `year`
 * @param {string} dateName - such as "the date the data asset was created",
 * which the messages start with
 * @returns {DateOutcome}
 */
export function readDate(boxes, dateName) {
  const parts = Object.fromEntries(
    dateParts.map((part) => [part, (boxes[part] ?? '').trim()])
  )
  const missing = dateParts.filter((part) => parts[part] === '')

  if (missing.length === dateParts.length) {
    return { status: 'blank' }
  }
  if (missing.length > 0) {
    return invalid(
      `${capitalised(dateName)} must include a ${missing.join(' and ')}`,
      missing
    )
  }
  if (parts.year.length !== yearDigits) {
    return invalid('Year must include 4 numbers', ['year'])
  }

  const numbers = {
    day: numberBetween(parts.day, {
      min: 1,
      max: maxDay,
      maxDigits: maxDayDigits
    }),
    month: monthNumber(parts.month),
    year: numberBetween(parts.year, {
      min: minYear,
      max: Number.MAX_SAFE_INTEGER,
      maxDigits: yearDigits
    })
  }
  const isReal =
    dateParts.every((part) => !Number.isNaN(numbers[part])) &&
    isCalendarDate(numbers)

  return isReal
    ? { status: 'valid', iso: toIso(numbers) }
    : invalid(
        `${capitalised(dateName)} must be a real date`,
        boxesAtFault(numbers)
      )
}

/**
 * The boxes of a saved calendar date, as the form shows them.
 * @param {unknown} iso - such as 2026-11-25
 * @returns {Record<string, string>} each box, empty for no date
 */
export function boxesOf(iso) {
  const match = isoDatePattern.exec(typeof iso === 'string' ? iso : '')
  if (!match) {
    return { day: '', month: '', year: '' }
  }

  const [, year, month, day] = match
  return {
    day: String(Number.parseInt(day, radix)),
    month: String(Number.parseInt(month, radix)),
    year
  }
}
