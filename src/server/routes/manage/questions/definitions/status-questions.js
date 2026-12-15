import { chooseMessages, singleQuestion } from './question-helpers.js'

const section = 'status'

export const statusQuestions = [
  singleQuestion({
    path: 'status/lifecycle',
    section,
    heading: 'What stage is the data asset at?',
    field: {
      type: 'radios',
      member: 'lifecycleState',
      list: 'dataAssetLifecycleStates',
      hint: 'This is about the data itself, not this catalogue entry',
      messages: chooseMessages('Select the stage the data asset is at')
    }
  }),
  singleQuestion({
    path: 'status/update-frequency',
    section,
    heading: 'How often is the data updated?',
    field: {
      type: 'radios',
      member: 'updateFrequency',
      list: 'updateFrequencies',
      messages: chooseMessages('Select how often the data is updated')
    }
  })
]
