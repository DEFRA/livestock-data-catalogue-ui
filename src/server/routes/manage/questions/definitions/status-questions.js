import { chooseMessages, singleQuestion } from './question-helpers.js'

/**
 * Status and updates (UI-PAGES.md section 5.5): the stage the data is at, and
 * how often it is updated. The lifecycle state is about the data itself, never
 * the catalogue entry's publication state, which only the actions change
 * (UD15, BQ21), though changing it is a material change.
 */

const section = 'status'

export const statusQuestions = [
  singleQuestion({
    path: 'status/lifecycle',
    section,
    heading: 'What stage is the data asset at?',
    field: {
      type: 'radios',
      id: 'lifecycleState',
      member: 'lifecycleState',
      list: 'dataAssetLifecycleStates',
      resourceType: 'dataAssetLifecycleStates',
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
      id: 'updateFrequency',
      member: 'updateFrequency',
      list: 'updateFrequencies',
      resourceType: 'updateFrequencies',
      messages: chooseMessages('Select how often the data is updated')
    }
  })
]
