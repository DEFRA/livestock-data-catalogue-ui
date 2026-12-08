import { addQuestions } from './add-questions.js'
import { changeDataOwnerQuestion } from './change-data-owner-question.js'
import { deliveryGroupQuestion } from './delivery-group-question.js'
import { itemQuestions } from './item-questions.js'

/**
 * Every question page about who is responsible (UI-PAGES.md section 5.6), in
 * the order of the plan. They are made into routes by the question routes
 * (ADR 8), and each is switched on in the registry (`manage-pages.js`).
 * @type {object[]}
 */
export const responsibilityQuestions = [
  deliveryGroupQuestion,
  ...addQuestions,
  changeDataOwnerQuestion,
  ...itemQuestions
]
