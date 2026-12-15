import { choiceField } from './choice-field.js'

export const searchedField = {
  ...choiceField,

  document: (field, value) => ({ attributes: { [field.member]: value } }),

  pointers: (field) => [`/data/attributes/${field.member}`]
}
