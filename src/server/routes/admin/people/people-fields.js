import Joi from 'joi'

import { choiceRule } from '#/server/common/helpers/forms/form-checks.js'

const minNameLength = 2
const maxNameLength = 100
const enterName = 'Enter their name'
const nameTooShort = 'Enter at least 2 characters of their name'
const nameTooLong = 'Name must be 100 characters or fewer'
const nameCharacters =
  'Name must only include letters, numbers, spaces, apostrophes, full stops and hyphens'
const selectPerson = 'Select the person'
const selectOrganisation = 'Select the organisation'

export const searchTextPattern = /^[\p{L}\p{M}\p{N} .'’-]*$/u

export const personFieldId = 'entraObjectId'
export const organisationFieldId = 'organisation'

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

export function personRule(ids) {
  return choiceRule(ids, selectPerson)
}

export function organisationRule(ids) {
  return choiceRule(ids, selectOrganisation)
}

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
