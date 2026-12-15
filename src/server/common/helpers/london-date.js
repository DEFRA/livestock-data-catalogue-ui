const calendarDatePattern = /^\d{4}-\d{2}-\d{2}$/
const londonDate = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/London',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit'
})

export function todayInLondon(now = new Date()) {
  return londonDate.format(now)
}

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

export function isCurrentOn(period, date) {
  const time = toTime(date)

  return (
    period.withdrawnFlag !== true &&
    startedBy(period.effectiveFromDate, time) &&
    notEndedBefore(period.effectiveToDate, time)
  )
}

export function isOpenOn(period, date) {
  const time = toTime(date)

  return (
    period.withdrawnFlag !== true &&
    !Number.isNaN(time) &&
    notEndedBefore(period.effectiveToDate, time)
  )
}
