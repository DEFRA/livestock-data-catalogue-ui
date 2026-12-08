import {
  addQuestion,
  dataAssetQuestion,
  webAddressQuestion
} from './related-add-questions.js'
import { removeQuestion } from './related-remove-question.js'

/**
 * Every question page about related resources (UI-PAGES.md section 5.9), in the
 * order of the plan: adding one takes up to 3 pages, then removing it. They are
 * made into routes by the question routes (ADR 8 to 11), and each is switched
 * on in the registry (`manage-pages.js`).
 * @type {object[]}
 */
export const relatedQuestions = [
  addQuestion,
  dataAssetQuestion,
  webAddressQuestion,
  removeQuestion
]
