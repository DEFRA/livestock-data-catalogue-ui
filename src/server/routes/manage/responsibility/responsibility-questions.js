import { addQuestions } from './add-questions.js'
import { changeDataOwnerQuestion } from './change-data-owner-question.js'
import { deliveryGroupQuestion } from './delivery-group-question.js'
import { itemQuestions } from './item-questions.js'

export const responsibilityQuestions = [
  deliveryGroupQuestion,
  ...addQuestions,
  changeDataOwnerQuestion,
  ...itemQuestions
]
