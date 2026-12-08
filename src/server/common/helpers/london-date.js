/**
 * Dates in London, for working out who is responsible today. The API's dates
 * are calendar dates (2026-12-08) with no time zone, so "today" is the date in
 * London, however the container's time zone is set.
 */

const calendarDatePattern = /^\d{4}-\d{2}-\d{2}$/
const londonDate = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/London',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit'
})

/**
 * @param {Date} [now]
 * @returns {string} the date in London, such as 2026-12-08
 */
export function todayInLondon(now = new Date()) {
  return londonDate.format(now)
}

/**
 * A calendar date as a number of milliseconds, so dates compare as numbers.
 * @param {unknown} value - such as 2026-12-08
 * @returns {number} NaN when it isn't a real calendar date
 */
function toTime(value) {
  return typeof value === 'string' && calendarDatePattern.test(value)
    ? Date.parse(value)
    : Number.NaN
}

function hasNoEnd(effectiveToDate) {
  return effectiveToDate === undefined || effectiveToDate === null
}

function startedBy(effectiveFromDate, time) {
  return toTime(effectiveFromDate) <= time
}

function notEndedBefore(effectiveToDate, time) {
  return hasNoEnd(effectiveToDate) || toTime(effectiveToDate) >= time
}

/**
 * Whether a responsibility (a governance assignment or a data custodian) holds
 * on a date: it started on or before the date, has no end or ends on or after
 * it, and hasn't been withdrawn. A date that isn't a real calendar date counts
 * as not current (a comparison with NaN is false), so a page fails closed.
 * @param {{ effectiveFromDate?: unknown, effectiveToDate?: unknown, withdrawnFlag?: unknown }} period
 * @param {string} date - such as 2026-12-08
 * @returns {boolean}
 */
export function isCurrentOn(period, date) {
  const time = toTime(date)

  return (
    period.withdrawnFlag !== true &&
    startedBy(period.effectiveFromDate, time) &&
    notEndedBefore(period.effectiveToDate, time)
  )
}

/**
 * Whether a responsibility has not been withdrawn and has not ended before a
 * date: it holds on the date, or it starts after it. A date that isn't a real
 * calendar date counts as ended, so a page fails closed.
 * @param {{ effectiveToDate?: unknown, withdrawnFlag?: unknown }} period
 * @param {string} date - such as 2026-12-08
 * @returns {boolean}
 */
export function isOpenOn(period, date) {
  const time = toTime(date)

  return (
    period.withdrawnFlag !== true &&
    !Number.isNaN(time) &&
    notEndedBefore(period.effectiveToDate, time)
  )
}
