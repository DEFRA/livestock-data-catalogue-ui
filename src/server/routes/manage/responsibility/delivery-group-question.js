import {
  chooseMessages,
  singleQuestion
} from '../questions/definitions/question-helpers.js'
import { deliveryGroupsList } from '../questions/fields/choice-field.js'
import { section } from './responsibility-words.js'

/**
 * "Which delivery group supports this data asset?" (UI-PAGES.md section 5.6):
 * the one change on the responsibility summary that a data steward may make
 * too. It saves with `PATCH` like every other question about the data asset,
 * and isn't material, so a published data asset says that catalogue users see
 * the change at once. "None" removes the delivery group.
 */

const message = 'Select a delivery group, or select None'

export const deliveryGroupQuestion = singleQuestion({
  path: `${section}/delivery-group`,
  section,
  heading: 'Which delivery group supports this data asset?',
  field: {
    type: 'radios',
    member: 'deliveryGroup',
    // Every delivery group (UD24), with its organisation as the hint
    list: deliveryGroupsList,
    noneText: 'None',
    messages: {
      ...chooseMessages(message),
      UNKNOWN_DELIVERY_GROUP: message
    }
  }
})
