import { todayInLondon } from '#/server/common/helpers/london-date.js'
import {
  chooseMessages,
  dateMessages,
  defineQuestion
} from '../questions/definitions/question-helpers.js'
import { boxesOf } from '../questions/fields/date-answer.js'
import { noneValue, peopleList } from '../questions/fields/choice-field.js'

const dateHint = 'For example, 27 3 2024'
const reviewedName = 'the date it was reviewed'
const nextReviewName = 'the date the next review is due'
const reviewerMessage = 'Select who reviewed it'
const approverMessage = 'Select who approved it, or select Nobody'
const dateOrderMessage =
  'The next review date must be the same as or after the date it was reviewed'

const reviewedMember = 'lastReviewedDate'

function dateField({ member, label, dateName }) {
  return {
    type: 'date',
    member,
    label,
    dateName,
    hint: dateHint,
    messages: {
      ...dateMessages(dateName, true),
      DATE_ORDER: dateOrderMessage
    }
  }
}

function startingAnswers() {
  const today = boxesOf(todayInLondon())

  return {
    ...Object.fromEntries(
      Object.entries(today).map(([part, value]) => [
        `${reviewedMember}-${part}`,
        value
      ])
    ),
    approvedBy: noneValue
  }
}

export const recordReviewQuestion = defineQuestion({
  path: 'review/record',
  section: 'review',
  heading: 'Record a review',
  hasSavedAnswers: false,
  savedAction: 'review-recorded',
  resolve: () => ({ keptAnswers: startingAnswers() }),
  fields: [
    dateField({
      member: reviewedMember,
      label: 'When was it reviewed?',
      dateName: reviewedName
    }),
    {
      type: 'radios',
      member: 'lastReviewedBy',
      label: 'Who reviewed it?',
      list: peopleList,
      messages: {
        ...chooseMessages(reviewerMessage),
        CHOOSE_REGISTERED_PERSON: reviewerMessage
      }
    },
    dateField({
      member: 'nextReviewDate',
      label: 'When is the next review due?',
      dateName: nextReviewName
    }),
    {
      type: 'radios',
      member: 'approvedBy',
      label: 'Who approved it? (optional)',
      list: peopleList,
      noneText: 'Nobody',
      messages: {
        ...chooseMessages(approverMessage),
        CHOOSE_REGISTERED_PERSON: approverMessage
      }
    }
  ]
})
