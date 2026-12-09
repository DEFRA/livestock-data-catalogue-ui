/**
 * A time as GOV.UK writes it (the style guide's "Dates" and "Times"), in London
 * whatever the container's time zone is: "25 November 2026, 10:38am". An hour
 * on the hour has no minutes ("5pm"), and 12 o'clock is "midday" or "midnight",
 * never "12pm" or "12am".
 */

const londonTime = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/London',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  hourCycle: 'h23'
})
const midnight = 0
const noon = 12
const hoursOnTheClock = 12
const minuteDigits = 2
const dateTimePattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/

function clockOf(hour, minute) {
  if (minute === 0 && hour === noon) {
    return 'midday'
  }
  if (minute === 0 && hour === midnight) {
    return 'midnight'
  }

  const onTheClock = hour % hoursOnTheClock || hoursOnTheClock
  const suffix = hour < noon ? 'am' : 'pm'
  const minutes =
    minute === 0 ? '' : `:${String(minute).padStart(minuteDigits, '0')}`
  return `${onTheClock}${minutes}${suffix}`
}

/**
 * @param {unknown} value - a date and time from the API, such as
 * 2026-11-25T10:38:00.000Z
 * @returns {string|undefined} "25 November 2026, 10:38am", or nothing when it
 * isn't a date and time, so the page leaves it out instead of failing
 */
export function formatLondonDateTime(value) {
  if (typeof value !== 'string' || !dateTimePattern.test(value)) {
    return undefined
  }

  const date = new Date(value)
  if (Number.isNaN(date.getTime())) {
    return undefined
  }

  const parts = Object.fromEntries(
    londonTime.formatToParts(date).map(({ type, value: part }) => [type, part])
  )
  const clock = clockOf(Number(parts.hour), Number(parts.minute))
  return `${parts.day} ${parts.month} ${parts.year}, ${clock}`
}
