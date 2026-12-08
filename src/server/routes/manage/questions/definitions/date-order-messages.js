import { formatCalendarDate } from '#/server/common/helpers/format-values.js'

/**
 * The words of a date out of order (`DATE_ORDER`, UI-PAGES.md section 5.5).
 * The API says which date is at fault, but not the other date of the pair,
 * which is on another page, so the words name it, from the data asset as it is
 * now: "The date the data asset was created must be the same as or before 3
 * March 2026, the date the data was last changed".
 */

const createdName = 'The date the data asset was created'
const sameOrBefore = 'must be the same as or before'
const sameOrAfter = 'must be the same as or after'

// A date as a number, so dates compare as numbers
const timeOf = (date) => Date.parse(date)

function isBefore(date, answer) {
  return (
    typeof date === 'string' &&
    typeof answer === 'string' &&
    timeOf(date) < timeOf(answer)
  )
}

/**
 * The creation date is after the date the data was last changed, or after the
 * date it was accepted, whichever is out of order.
 * @param {{ attributes: object, answer: string }} data - the data asset's
 * attributes now, and the creation date the user gave
 * @returns {string}
 */
export function createdDateOrderMessage({ attributes, answer }) {
  const [date, name] = [
    [attributes.modificationDate, 'the date the data was last changed'],
    [attributes.acceptanceDate, 'the date it was accepted']
  ].find(([other]) => isBefore(other, answer)) ?? [undefined, undefined]

  return date
    ? `${createdName} ${sameOrBefore} ${formatCalendarDate(date)}, ${name}`
    : `${createdName} ${sameOrBefore} the other dates saved for this data asset`
}

/**
 * The date the data was last changed is before the creation date.
 * @param {{ attributes: object }} data
 * @returns {string}
 */
export function lastChangedDateOrderMessage({ attributes }) {
  const created = formatCalendarDate(attributes.creationDate)
  const name = 'The date the data was last changed'

  return created
    ? `${name} ${sameOrAfter} ${created}, the date it was created`
    : `${name} ${sameOrAfter} the date the data asset was created`
}

/** The valid-to date is before the valid-from date */
export const validDateOrderMessage =
  'The date the data asset is valid to must be the same as or after the date it is valid from'

/** The period ends before it starts */
export const coverageDateOrderMessage =
  'The end of the period must be the same as or after the start'
