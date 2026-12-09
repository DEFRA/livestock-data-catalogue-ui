import { todayInLondon } from '#/server/common/helpers/london-date.js'
import {
  chooseMessages,
  dateMessages,
  defineQuestion
} from '../questions/definitions/question-helpers.js'
import { boxesOf } from '../questions/fields/date-answer.js'
import { noneValue, peopleList } from '../questions/fields/choice-field.js'

/**
 * Recording a review (UI-PAGES.md section 5.13, journeys 2 and 3 criterion 19):
 * when it was reviewed, who reviewed it, when the next review is due and, if
 * anyone, who approved it. It saves with `PATCH` like every other question about
 * the data asset, and returns to the Review summary. A review is not a material
 * change, so a published data asset stays published (Q41), and the page says
 * catalogue users see it at once.
 *
 * It records a new review, so it shows none of the last one: the date it was
 * reviewed is today (as tested in the prototype), the next review date and the
 * reviewer are blank, and "Nobody" is chosen for the approver, who is optional.
 * The next review date is never worked out for the user (Q36).
 */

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

/** What the form starts with: today's date, and "Nobody" for the approver */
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
      // The registered people, every one (UD24), with their organisation and
      // email address as the hint (S03)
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
