import { formatCalendarDate } from '#/server/common/helpers/format-values.js'

const createdName = 'The date the data asset was created'
const sameOrBefore = 'must be the same as or before'
const sameOrAfter = 'must be the same as or after'

const timeOf = (date) => Date.parse(date)

function isBefore(date, answer) {
  return (
    typeof date === 'string' &&
    typeof answer === 'string' &&
    timeOf(date) < timeOf(answer)
  )
}

export function createdDateOrderMessage({ attributes, answer }) {
  const [date, name] = [
    [attributes.modificationDate, 'the date the data was last changed'],
    [attributes.acceptanceDate, 'the date it was accepted']
  ].find(([other]) => isBefore(other, answer)) ?? [undefined, undefined]

  return date
    ? `${createdName} ${sameOrBefore} ${formatCalendarDate(date)}, ${name}`
    : `${createdName} ${sameOrBefore} the other dates saved for this data asset`
}

export function lastChangedDateOrderMessage({ attributes }) {
  const created = formatCalendarDate(attributes.creationDate)
  const name = 'The date the data was last changed'

  return created
    ? `${name} ${sameOrAfter} ${created}, the date it was created`
    : `${name} ${sameOrAfter} the date the data asset was created`
}

export const validDateOrderMessage =
  'The date the data asset is valid to must be the same as or after the date it is valid from'

export const coverageDateOrderMessage =
  'The end of the period must be the same as or after the start'
