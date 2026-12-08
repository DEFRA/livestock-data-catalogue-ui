import { chooseMessages, singleQuestion } from './question-helpers.js'

/**
 * Categories, keywords and jurisdictions (UI-PAGES.md section 5.5). Each is
 * material (UD15), so a published data asset is warned on every page.
 */

const section = 'classification'
const selectAll = 'Select all that apply'

export const classificationQuestions = [
  singleQuestion({
    path: 'classification/categories',
    section,
    heading: 'Which categories describe this data asset?',
    field: {
      type: 'checkboxes',
      id: 'categories',
      member: 'categories',
      list: 'categories',
      resourceType: 'categories',
      hint: selectAll,
      messages: chooseMessages('Select at least one category')
    }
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
    field: {
      type: 'checkboxes',
      id: 'jurisdictions',
      member: 'jurisdictions',
      list: 'jurisdictions',
      resourceType: 'jurisdictions',
      hint: selectAll,
      messages: chooseMessages('Select at least one jurisdiction')
    }
  })
]
