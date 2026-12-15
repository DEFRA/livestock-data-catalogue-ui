import {
  chooseMessages,
  singleQuestion
} from '../questions/definitions/question-helpers.js'
import { deliveryGroupsList } from '../questions/fields/choice-field.js'
import { section } from './responsibility-words.js'

const message = 'Select a delivery group, or select None'

export const deliveryGroupQuestion = singleQuestion({
  path: `${section}/delivery-group`,
  section,
  heading: 'Which delivery group supports this data asset?',
  field: {
    type: 'radios',
    member: 'deliveryGroup',
    list: deliveryGroupsList,
    noneText: 'None',
    messages: {
      ...chooseMessages(message),
      UNKNOWN_DELIVERY_GROUP: message
    }
  }
})
