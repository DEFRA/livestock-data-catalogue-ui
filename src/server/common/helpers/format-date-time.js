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
