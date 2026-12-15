import { aboutQuestions } from './about-questions.js'
import { accessQuestions } from './access-questions.js'
import { classificationQuestions } from './classification-questions.js'
import { datesQuestions } from './dates-questions.js'
import { reviewQuestions } from './review-questions.js'
import { statusQuestions } from './status-questions.js'

export const questions = [
  ...aboutQuestions,
  ...classificationQuestions,
  ...statusQuestions,
  ...accessQuestions,
  ...datesQuestions,
  ...reviewQuestions
]
