import Joi from 'joi'

import { choiceRule } from '#/server/common/helpers/forms/form-checks.js'

/**
 * The questions on the people pages (UI-PAGES.md section 6.4): the words, and
 * how each answer is checked.
 */

const minNameLength = 2
const maxNameLength = 100
const enterName = 'Enter their name'
const nameTooShort = 'Enter at least 2 characters of their name'
const nameTooLong = 'Name must be 100 characters or fewer'
const nameCharacters =
  'Name must only include letters, numbers, spaces, apostrophes, full stops and hyphens'
const selectPerson = 'Select the person'
const selectOrganisation = 'Select the organisation'

// The API's own rule for the words to search for: letters, combining marks,
// digits, spaces, apostrophes, full stops and hyphens. A test compares it
// with the pinned contract's
export const searchTextPattern = /^[\p{L}\p{M}\p{N} .'’-]*$/u

export const personFieldId = 'entraObjectId'
export const organisationFieldId = 'organisation'

/**
 * The name typed to find someone: trimmed, in Unicode NFC as the API reads it,
 * of 2 to 100 characters, and only characters the API accepts. It is never put
 * in an address.
 */
export const nameRule = Joi.string()
  .trim()
  .normalize('NFC')
  .min(minNameLength)
  .max(maxNameLength)
  .pattern(searchTextPattern)
  .required()
  .messages({
    'any.required': enterName,
    'string.empty': enterName,
    'string.min': nameTooShort,
    'string.max': nameTooLong,
    'string.pattern.base': nameCharacters
  })

/**
 * The person chosen from the people found: one of them, and nobody else.
 * @param {string[]} ids - the Object IDs found
 */
export function personRule(ids) {
  return choiceRule(ids, selectPerson)
}

/**
 * The organisation chosen to register them with: one that was offered.
 * @param {string[]} ids - the organisations' IDs
 */
export function organisationRule(ids) {
  return choiceRule(ids, selectOrganisation)
}

/**
 * Where the API's errors about the name are shown, for `formErrorsFrom`.
 */
export const searchApiFields = {
  '/data/attributes/searchText': {
    id: 'name',
    messages: {
      REQUIRED: enterName,
      SEARCH_TERMS_TOO_SHORT: nameTooShort,
      SEARCH_TERMS_TOO_LONG: nameTooLong,
      INVALID_FORMAT: nameCharacters
    }
  }
}

/**
 * Where the API's errors about registering are shown, for `formErrorsFrom`: a
 * problem with the organisation, on the organisation question. A person who is
 * already registered, or no longer in Microsoft Entra ID, is a page that
 * explains, not an error on a question.
 */
const organisationErrors = {
  id: organisationFieldId,
  messages: {
    REQUIRED: selectOrganisation,
    UNKNOWN_ORGANISATION: selectOrganisation
  }
}

export const registerApiFields = {
  '/data/relationships/organisation': organisationErrors,
  '/data/relationships/organisation/data': organisationErrors
}
