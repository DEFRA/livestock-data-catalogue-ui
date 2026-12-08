import { aboutQuestions } from './about-questions.js'
import { accessQuestions } from './access-questions.js'
import { classificationQuestions } from './classification-questions.js'
import { datesQuestions } from './dates-questions.js'
import { reviewQuestions } from './review-questions.js'
import { statusQuestions } from './status-questions.js'

/**
 * Every question page that is built (UI-PAGES.md section 5.5), in the order of
 * the plan. A pull request that adds a group of pages adds it here and
 * switches its pages on in the registry (`manage-pages.js`).
 * @type {object[]}
 */
export const questions = [
  ...aboutQuestions,
  ...classificationQuestions,
  ...statusQuestions,
  ...accessQuestions,
  ...datesQuestions,
  ...reviewQuestions
]
