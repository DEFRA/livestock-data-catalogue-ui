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
 * Whether a responsibility (a governance assignment or a data custodian) holds
 * on a date: it started on or before the date, has no end or ends on or after
 * it, and hasn't been withdrawn. A date that isn't a calendar date counts as
 * not current, so a page fails closed. Calendar dates compare as text.
 * @param {{ effectiveFromDate?: unknown, effectiveToDate?: unknown, withdrawnFlag?: unknown }} period
 * @param {string} date - such as 2026-12-08
 * @returns {boolean}
 */
export function isCurrentOn(period, date) {
  const { effectiveFromDate, effectiveToDate, withdrawnFlag } = period
  const hasEnd = effectiveToDate !== undefined && effectiveToDate !== null

  return (
    withdrawnFlag !== true &&
    typeof effectiveFromDate === 'string' &&
    calendarDatePattern.test(effectiveFromDate) &&
    effectiveFromDate <= date &&
    (!hasEnd ||
      (typeof effectiveToDate === 'string' &&
        calendarDatePattern.test(effectiveToDate) &&
        effectiveToDate >= date))
  )
}
