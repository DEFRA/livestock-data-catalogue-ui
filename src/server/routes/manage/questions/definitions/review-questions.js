import { singleQuestion } from './question-helpers.js'

/**
 * The review frequency (UI-PAGES.md section 5.5): a whole number of months.
 * Recording a review is its own page (section 5.13, U20). The number is not
 * material, so a published data asset stays published.
 */

export const reviewQuestions = [
  singleQuestion({
    path: 'review/frequency',
    section: 'review',
    heading: 'How often should this entry be reviewed? (optional)',
    field: {
      type: 'frequency',
      control: 'text',
      id: 'reviewFrequencyMonthQuantity',
      member: 'reviewFrequencyMonthQuantity',
      classes: 'govuk-input--width-3',
      inputmode: 'numeric',
      suffix: 'months',
      hasSpellcheck: false,
      hint: 'Enter a number of months, for example 12',
      messages: {
        NOT_A_WHOLE_NUMBER:
          'Enter the review frequency as a whole number of months'
      }
    }
  })
]
