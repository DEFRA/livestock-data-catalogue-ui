const secondMs = 1000
const minuteMs = 60 * secondMs
const hourMs = 60 * minuteMs

function plural(count, unit) {
  return `${count} ${unit}${count === 1 ? '' : 's'}`
}

/**
 * Writes a time span the way the pages do, in the largest whole unit that
 * fits exactly: "4 hours", "90 minutes" or "45 seconds".
 * @param {number} milliseconds - a whole number of seconds, above zero
 * @returns {string}
 */
export function formatDuration(milliseconds) {
  if (
    !Number.isInteger(milliseconds) ||
    milliseconds <= 0 ||
    milliseconds % secondMs !== 0
  ) {
    throw new Error('A duration must be a whole number of seconds above zero')
  }

  if (milliseconds % hourMs === 0) {
    return plural(milliseconds / hourMs, 'hour')
  }

  if (milliseconds % minuteMs === 0) {
    return plural(milliseconds / minuteMs, 'minute')
  }

  return plural(milliseconds / secondMs, 'second')
}
