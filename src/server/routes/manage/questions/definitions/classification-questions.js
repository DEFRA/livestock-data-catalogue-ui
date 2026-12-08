import { chooseMessages, singleQuestion } from './question-helpers.js'

/**
 * Categories, keywords and jurisdictions (UI-PAGES.md section 5.5). Each is
 * material (UD15), so a published data asset is warned on every page.
 */

const section = 'classification'

/**
 * Ticked from a list that has the same name as the member it saves (a code is
 * the ID of a value).
 * @param {string} name - `categories` or `jurisdictions`
 * @param {string} message - for none ticked, and a code that isn't in the list
 */
function checkboxesField(name, message) {
  return {
    type: 'checkboxes',
    id: name,
    member: name,
    list: name,
    resourceType: name,
    hint: 'Select all that apply',
    messages: chooseMessages(message)
  }
}

export const classificationQuestions = [
  singleQuestion({
    path: 'classification/categories',
    section,
    heading: 'Which categories describe this data asset?',
    field: checkboxesField('categories', 'Select at least one category')
  }),
  singleQuestion({
    path: 'classification/keywords',
    section,
    heading: 'Add keywords',
    // The names of the keywords it has now are in the box
    include: 'keywords',
    field: {
      type: 'keywords',
      control: 'textarea',
      id: 'keywords',
      member: 'keywords',
      rows: 8,
      hint: 'Enter each keyword on a new line, for example cattle',
      messages: {
        // The UI's own checks, by what they found
        none: 'Enter at least one keyword',
        tooLong: 'Each keyword must be 200 characters or fewer',
        tooMany: 'Enter 30 keywords or fewer',
        tooMuch: 'Enter 30 keywords or fewer, each 200 characters or fewer',
        // The API's codes for the same
        REQUIRED: 'Enter at least one keyword',
        TOO_LONG: 'Each keyword must be 200 characters or fewer',
        TOO_MANY_ITEMS: 'Enter 30 keywords or fewer'
      }
    }
  }),
  singleQuestion({
    path: 'classification/jurisdictions',
    section,
    heading: 'Where does this data asset apply?',
    field: checkboxesField('jurisdictions', 'Select at least one jurisdiction')
  })
]
