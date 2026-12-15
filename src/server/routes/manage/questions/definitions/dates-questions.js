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

const section = 'dates'
const dateHint = 'For example, 27 3 2024'
const noEndDateHint =
  'Leave this blank if it has no end date – for example, 27 3 2024'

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
