import { chooseMessages, singleQuestion } from './question-helpers.js'

const section = 'classification'

function checkboxesField(name, message) {
  return {
    type: 'checkboxes',
    member: name,
    list: name,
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
    include: 'keywords',
    field: {
      type: 'keywords',
      member: 'keywords',
      rows: 8,
      hint: 'Enter each keyword on a new line, for example cattle',
      messages: {
        none: 'Enter at least one keyword',
        tooLong: 'Each keyword must be 200 characters or fewer',
        tooMany: 'Enter 30 keywords or fewer',
        tooMuch: 'Enter 30 keywords or fewer, each 200 characters or fewer',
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
