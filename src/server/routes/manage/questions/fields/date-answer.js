import { capitalised } from '#/server/common/helpers/format-values.js'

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
const minYear = 1000
const isoPartDigits = 2
const radix = 10
const digitsPattern = /^\d+$/
const isoDatePattern = /^(\d{4})-(\d{2})-(\d{2})$/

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

function boxesAtFault(numbers) {
  const alone = dateParts.filter((part) => Number.isNaN(numbers[part]))
  return alone.length > 0 ? alone : dateParts
}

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
