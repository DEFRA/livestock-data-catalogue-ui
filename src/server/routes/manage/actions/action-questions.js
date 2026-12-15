import { recordReviewQuestion } from './review-question.js'
import { deleteQuestion } from './delete-question.js'
import { deprecateQuestion } from './deprecate-question.js'
import { retireQuestion } from './retire-question.js'

export const actionQuestions = [
  recordReviewQuestion,
  deprecateQuestion,
  retireQuestion,
  deleteQuestion
]
