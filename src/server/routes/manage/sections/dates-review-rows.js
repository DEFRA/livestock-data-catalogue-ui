import { relatedResource } from '#/server/common/helpers/catalogue-api/json-api.js'
import { formatCalendarDate } from '#/server/common/helpers/format-values.js'
import { describePerson } from '../../data-assets/data-asset-people.js'
import { timePeriod } from '../../data-assets/data-asset-sections.js'
import { shownRow } from './answer-rows.js'

/**
 * The rows of the sections about dates and about review (UI-PAGES.md section
 * 5.4). The Metadata Date and the Acceptance Date are never asked for: the API
 * sets them. A review is recorded on its own page, so only the review
 * frequency has a Change link.
 */

// "Valid from 1 February 2026, with no end date" when there is no end (S06)
function validPeriod(attributes) {
  const from = formatCalendarDate(attributes.validFromDate)
  const to = formatCalendarDate(attributes.validToDate)

  if (!from) {
    return undefined
  }
  return to ? `${from} to ${to}` : `From ${from}, with no end date`
}

export function datesRows({ data, answerRow }) {
  const { attributes } = data
  const deleted = formatCalendarDate(attributes.deletionDate)

  return [
    answerRow({
      key: 'Created',
      value: formatCalendarDate(attributes.creationDate),
      question: 'dates/created',
      hiddenText: 'date the data asset was created',
      members: ['creationDate'],
      isRequired: true,
      missingText: 'Enter the date the data asset was created'
    }),
    shownRow(
      'Accepted',
      formatCalendarDate(attributes.acceptanceDate) ??
        'Set when it is first published'
    ),
    answerRow({
      key: 'Data last changed',
      value: formatCalendarDate(attributes.modificationDate),
      question: 'dates/last-changed',
      hiddenText: 'date the data was last changed',
      members: ['modificationDate'],
      isRequired: true,
      missingText: 'Enter the date the data was last changed'
    }),
    // Only the date it is valid from is material and needed to publish
    answerRow({
      key: 'Valid',
      value: validPeriod(attributes),
      question: 'dates/valid',
      members: ['validFromDate', 'validToDate'],
      isRequired: true,
      missingText: 'Enter the date the data asset is valid from',
      hiddenText: 'dates it is valid'
    }),
    answerRow({
      key: 'Period covered',
      value: timePeriod(
        attributes.coverageStartDate,
        attributes.coverageEndDate
      ),
      question: 'dates/coverage',
      hiddenText: 'period the data covers',
      members: ['coverageStartDate', 'coverageEndDate']
    }),
    answerRow({
      key: 'Area covered',
      value: attributes.spatialCoverageDescription,
      question: 'dates/area',
      hiddenText: 'area the data covers',
      members: ['spatialCoverageDescription']
    }),
    shownRow(
      'Catalogue entry last changed',
      formatCalendarDate(attributes.metadataDate)
    ),
    ...(deleted ? [shownRow('Data deleted', deleted)] : [])
  ]
}

function reviewFrequency(months) {
  if (typeof months !== 'number' || !Number.isInteger(months)) {
    return undefined
  }
  return `Every ${months} ${months === 1 ? 'month' : 'months'}`
}

function personNameOf(data, relationship, included) {
  const person = relatedResource(data, relationship, included)
  return person ? describePerson(person) : undefined
}

export function reviewRows({ data, included, answerRow }) {
  const { attributes } = data

  return [
    answerRow({
      key: 'Review frequency',
      value: reviewFrequency(attributes.reviewFrequencyMonthQuantity),
      question: 'review/frequency',
      hiddenText: 'review frequency',
      members: ['reviewFrequencyMonthQuantity']
    }),
    shownRow('Last reviewed', formatCalendarDate(attributes.lastReviewedDate)),
    shownRow('Reviewed by', personNameOf(data, 'lastReviewedBy', included)),
    shownRow('Next review due', formatCalendarDate(attributes.nextReviewDate)),
    shownRow('Approved by', personNameOf(data, 'approvedBy', included))
  ]
}
