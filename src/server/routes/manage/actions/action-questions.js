import { recordReviewQuestion } from './review-question.js'
import { deleteQuestion } from './delete-question.js'
import { deprecateQuestion } from './deprecate-question.js'
import { retireQuestion } from './retire-question.js'

/**
 * The pages that record a review and change a data asset's publication state
 * (UI-PAGES.md sections 5.13 to 5.16): question pages like the others, so each
 * has the revision check, the 412 page and every refusal in one place
 * (ADR 12). Each is registered in the registry (manage-pages.js).
 */
export const actionQuestions = [
  recordReviewQuestion,
  deprecateQuestion,
  retireQuestion,
  deleteQuestion
]
