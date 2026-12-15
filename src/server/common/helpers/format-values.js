import { format, isValid, parseISO } from 'date-fns'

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
const authorityEnd = /[/?#]/

export function formatCalendarDate(date) {
  if (typeof date !== 'string' || !calendarDatePattern.test(date)) {
    return undefined
  }

  const parsed = parseISO(date)
  return isValid(parsed) ? format(parsed, dateFormat) : undefined
}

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

export function truncateText(text, maxLength) {
  const characters = Array.from(typeof text === 'string' ? text : '')
  if (characters.length <= maxLength) {
    return characters.join('')
  }

  const cut = characters.slice(0, maxLength).join('')
  const lastSpace = cut.lastIndexOf(' ')
  return `${(lastSpace > 0 ? cut.slice(0, lastSpace) : cut).trimEnd()}${ellipsis}`
}

export function capitalised(text) {
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}`
}
