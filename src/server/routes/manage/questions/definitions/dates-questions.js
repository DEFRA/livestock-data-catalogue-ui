import {
  coverageDateOrderMessage,
  createdDateOrderMessage,
  lastChangedDateOrderMessage,
  validDateOrderMessage
} from './date-order-messages.js'
import {
  dateMessages,
  defineQuestion,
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

// A date that is needed has "Enter [date name]", which makes it required
function dateField({ member, dateName, isRequired, ...field }) {
  return {
    type: 'date',
    member,
    dateName,
    hint: dateHint,
    ...field,
    messages: { ...dateMessages(dateName, isRequired), ...field.messages }
  }
}

export const datesQuestions = [
  singleQuestion({
    path: 'dates/created',
    section,
    heading: 'When was the data asset created?',
    field: dateField({
      member: 'creationDate',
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
      member: 'modificationDate',
      dateName: 'the date the data was last changed',
      isRequired: true,
      hint: 'The last change to the data itself, not to this catalogue entry – for example, 27 3 2024',
      dateOrderMessage: lastChangedDateOrderMessage
    })
  }),
  defineQuestion({
    path: 'dates/valid',
    section,
    heading: 'When is the data asset valid?',
    // Only "Valid from" is material, so a published data asset's page names it
    fields: [
      dateField({
        member: 'validFromDate',
        label: 'Valid from',
        dateName: 'the date the data asset is valid from',
        isRequired: true,
        messages: { DATE_ORDER: validDateOrderMessage }
      }),
      dateField({
        member: 'validToDate',
        label: 'Valid to (optional)',
        dateName: 'the date the data asset is valid to',
        hint: noEndDateHint,
        messages: { DATE_ORDER: validDateOrderMessage }
      })
    ]
  }),
  defineQuestion({
    path: 'dates/coverage',
    section,
    heading: 'What period does the data cover? (optional)',
    fields: [
      dateField({
        member: 'coverageStartDate',
        label: 'From',
        dateName: 'the start of the period',
        messages: { DATE_ORDER: coverageDateOrderMessage }
      }),
      dateField({
        member: 'coverageEndDate',
        label: 'To',
        dateName: 'the end of the period',
        messages: { DATE_ORDER: coverageDateOrderMessage }
      })
    ]
  }),
  singleQuestion({
    path: 'dates/area',
    section,
    heading: 'What area does the data cover? (optional)',
    field: shortTextField({
      member: 'spatialCoverageDescription',
      name: 'Area',
      max: 2000,
      hint: 'For example, England'
    })
  })
]
