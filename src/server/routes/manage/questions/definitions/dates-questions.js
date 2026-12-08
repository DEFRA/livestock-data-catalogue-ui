import {
  coverageDateOrderMessage,
  createdDateOrderMessage,
  lastChangedDateOrderMessage,
  validDateOrderMessage
} from './date-order-messages.js'
import {
  dateMessages,
  shortTextField,
  singleQuestion
} from './question-helpers.js'

/**
 * Dates and coverage (UI-PAGES.md section 5.5): when the data asset was
 * created, when the data was last changed, when it is valid, what period and
 * area the data covers. The Metadata Date and the Acceptance Date are never
 * asked for: the API sets them (S06, Q29, Q30). A date is typed in 3 boxes
 * (UI-PAGES.md section 1), and each page has the messages of the Dates
 * pattern. A date that is out of order with another gets words that name the
 * other date, which is on another page.
 */

const section = 'dates'
const dateHint = 'For example, 27 3 2024'
const noEndDateHint =
  'Leave this blank if it has no end date – for example, 27 3 2024'

function dateField({ id, dateName, isRequired, ...field }) {
  return {
    type: 'date',
    id,
    member: id,
    dateName,
    isRequired,
    hint: dateHint,
    ...field,
    messages: { ...dateMessages(dateName), ...field.messages }
  }
}

export const datesQuestions = [
  singleQuestion({
    path: 'dates/created',
    section,
    heading: 'When was the data asset created?',
    field: dateField({
      id: 'creationDate',
      dateName: 'the date the data asset was created',
      isRequired: true,
      dateOrderMessage: createdDateOrderMessage
    })
  }),
  singleQuestion({
    path: 'dates/last-changed',
    section,
    heading: 'When was the data last changed?',
    field: dateField({
      id: 'modificationDate',
      dateName: 'the date the data was last changed',
      isRequired: true,
      hint: 'The last change to the data itself, not to this catalogue entry – for example, 27 3 2024',
      dateOrderMessage: lastChangedDateOrderMessage
    })
  }),
  {
    path: 'dates/valid',
    section,
    heading: 'When is the data asset valid?',
    // Only "Valid from" is material, so a published data asset's page names it
    fields: [
      dateField({
        id: 'validFromDate',
        label: 'Valid from',
        dateName: 'the date the data asset is valid from',
        isRequired: true,
        messages: { DATE_ORDER: validDateOrderMessage }
      }),
      dateField({
        id: 'validToDate',
        label: 'Valid to (optional)',
        dateName: 'the date the data asset is valid to',
        isRequired: false,
        hint: noEndDateHint,
        messages: { DATE_ORDER: validDateOrderMessage }
      })
    ]
  },
  {
    path: 'dates/coverage',
    section,
    heading: 'What period does the data cover? (optional)',
    fields: [
      dateField({
        id: 'coverageStartDate',
        label: 'From',
        dateName: 'the start of the period',
        isRequired: false,
        messages: { DATE_ORDER: coverageDateOrderMessage }
      }),
      dateField({
        id: 'coverageEndDate',
        label: 'To',
        dateName: 'the end of the period',
        isRequired: false,
        messages: { DATE_ORDER: coverageDateOrderMessage }
      })
    ]
  },
  singleQuestion({
    path: 'dates/area',
    section,
    heading: 'What area does the data cover? (optional)',
    field: shortTextField({
      id: 'spatialCoverageDescription',
      name: 'Area',
      max: 2000,
      hint: 'For example, England'
    })
  })
]
