import { choiceField } from './choice-field.js'

/**
 * A question answered by choosing one of the results of a search the page
 * ran (UI-PAGES.md section 5.9, UD14): radios, like a choice, but the choices
 * are what the search found, so they are not read with the other lists (they
 * are the page's `search`, see question-context.js), and the answer is not a
 * link to a record but the text of an attribute: the identifier of the data
 * asset that is the target of a relationship.
 *
 * Only what the search offered is accepted back (an allow-list), which is the
 * choice kind's rule. Every other function is the choice kind's, so the page
 * draws and checks it as it does any radios.
 */

export const searchedField = {
  ...choiceField,

  document: (field, value) => ({ attributes: { [field.member]: value } }),

  pointers: (field) => [`/data/attributes/${field.member}`]
}
