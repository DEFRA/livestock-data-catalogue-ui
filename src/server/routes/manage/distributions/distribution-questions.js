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
