import {
  addDistributionQuestion,
  choiceQuestions,
  nameQuestion
} from './name-and-choice-questions.js'
import {
  addDataServiceQuestion,
  addressesQuestion,
  dataServiceQuestion,
  removeQuestion,
  versionAndSizeQuestion
} from './detail-questions.js'

/**
 * Every question page about distributions (UI-PAGES.md section 5.7), in the
 * order of the plan: adding one, its name, then each question in the order they
 * are asked, then removing it. They are made into routes by the question routes
 * (ADR 8 and 9), and each is switched on in the registry (`manage-pages.js`).
 * @type {object[]}
 */
export const distributionQuestions = [
  addDistributionQuestion,
  nameQuestion,
  ...choiceQuestions,
  addressesQuestion,
  dataServiceQuestion,
  addDataServiceQuestion,
  versionAndSizeQuestion,
  removeQuestion
]
