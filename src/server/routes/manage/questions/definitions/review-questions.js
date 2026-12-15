import { errorTable } from '#/server/common/helpers/catalogue-api/errors.js'
import { singleQuestion } from './question-helpers.js'

export const reviewQuestions = [
  singleQuestion({
    path: 'review/frequency',
    section: 'review',
    heading: 'How often should this entry be reviewed? (optional)',
    field: {
      type: 'frequency',
      member: 'reviewFrequencyMonthQuantity',
      classes: 'govuk-input--width-3',
      inputmode: 'numeric',
      suffix: 'months',
      hasSpellcheck: false,
      hint: 'Enter a number of months, for example 12',
      messages: {
        NOT_A_WHOLE_NUMBER:
          'Enter the review frequency as a whole number of months',
        REVIEW_FREQUENCY_TOO_HIGH: errorTable.REVIEW_FREQUENCY_TOO_HIGH.message
      }
    }
  })
]
