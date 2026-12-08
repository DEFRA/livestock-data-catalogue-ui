import {
  maxReferenceCodeLength,
  referenceCodePattern
} from '#/server/common/helpers/catalogue-api/path-patterns.js'
import { textRule } from '../admin-form.js'
import { webAddressPattern } from '../organisations/organisation-fields.js'

/**
 * The questions on the page to add a reference value (UI-PAGES.md section
 * 6.5): each field's words, how its answer is checked, and where the API's
 * errors about it are shown. Which fields a list has depends on the list: a
 * licence has no description, and four lists have extra members.
 */

const maxNameLength = 200
const maxDescriptionLength = 2000
const maxMemberLength = 200
const maxAddressLength = 2048
const personalDataHint =
  'Do not include personal data or anything above OFFICIAL'
const invalidCodeMessage =
  'Code must be capital letters, numbers, underscores or hyphens'
const invalidAddressMessage =
  'Enter the address in the correct format, like https://www.example.com'
const addressTooLongMessage = 'Address must be 2,048 characters or fewer'
const addressExample = 'For example, https://www.example.com'

const attributePointer = (name) => `/data/attributes/${name}`

const codeField = {
  id: 'code',
  label: 'Code',
  hint: 'Capital letters, numbers, underscores or hyphens, for example LIVESTOCK_UNIT',
  control: 'text',
  hasSpellcheck: false,
  pointers: [attributePointer('code')],
  messages: {
    REQUIRED: 'Enter a code',
    TOO_LONG: 'Code must be 50 characters or fewer',
    INVALID_FORMAT: invalidCodeMessage
  }
}

const nameField = {
  id: 'name',
  label: 'Name',
  control: 'text',
  pointers: [attributePointer('name')],
  messages: {
    REQUIRED: 'Enter a name',
    TOO_LONG: 'Name must be 200 characters or fewer',
    NAME_IN_USE: 'A value with this name already exists'
  }
}

const descriptionField = {
  id: 'description',
  label: 'Description (optional)',
  hint: personalDataHint,
  control: 'characterCount',
  maxLength: maxDescriptionLength,
  pointers: [attributePointer('description')],
  messages: { TOO_LONG: 'Description must be 2,000 characters or fewer' }
}

/**
 * An extra member as a field. They are optional in the API, so the page says
 * so, and never refuses a value the API accepts.
 */
function extraField({ id, label, kind, example }) {
  const isAddress = kind === 'address'

  return {
    id,
    label: `${label} (optional)`,
    hint: isAddress ? addressExample : `For example, ${example}`,
    control: 'text',
    hasSpellcheck: false,
    pointers: [attributePointer(id)],
    messages: isAddress
      ? {
          TOO_LONG: addressTooLongMessage,
          INVALID_URI: invalidAddressMessage
        }
      : { TOO_LONG: `${label} must be 200 characters or fewer` }
  }
}

/**
 * The fields of a list's add page, in the order the page asks them.
 * @param {import('./reference-list-catalogue.js').ReferenceListPage} page
 */
export function fieldsFor(page) {
  return [
    codeField,
    nameField,
    ...(page.hasDescription ? [descriptionField] : []),
    ...page.extras.map(extraField)
  ]
}

/**
 * The code, with its lower-case letters made capitals (UI-PAGES.md section
 * 6.5). Only the letters a to z change: a space or a symbol stays as typed, so
 * it is refused rather than silently repaired, and a letter such as "ß" is
 * never turned into others.
 * @param {string} code
 * @returns {string}
 */
export function capitaliseCode(code) {
  return code.replaceAll(/[a-z]+/g, (letters) => letters.toUpperCase())
}

function extraRule({ kind, label }) {
  if (kind === 'address') {
    return textRule({
      max: maxAddressLength,
      tooLongMessage: addressTooLongMessage
    })
      .pattern(webAddressPattern)
      .messages({ 'string.pattern.base': invalidAddressMessage })
  }

  return textRule({
    max: maxMemberLength,
    tooLongMessage: `${label} must be 200 characters or fewer`
  })
}

/**
 * How each answer is checked, for one list.
 * @param {import('./reference-list-catalogue.js').ReferenceListPage} page
 * @returns {Record<string, import('joi').Schema>}
 */
export function referenceValueRules(page) {
  return {
    code: textRule({
      isRequired: true,
      requiredMessage: codeField.messages.REQUIRED,
      max: maxReferenceCodeLength,
      tooLongMessage: codeField.messages.TOO_LONG
    })
      .custom(capitaliseCode)
      .pattern(referenceCodePattern)
      .messages({ 'string.pattern.base': invalidCodeMessage }),
    name: textRule({
      isRequired: true,
      requiredMessage: nameField.messages.REQUIRED,
      max: maxNameLength,
      tooLongMessage: nameField.messages.TOO_LONG
    }),
    ...(page.hasDescription
      ? {
          description: textRule({
            max: maxDescriptionLength,
            tooLongMessage: descriptionField.messages.TOO_LONG
          })
        }
      : {}),
    ...Object.fromEntries(
      page.extras.map((extra) => [extra.id, extraRule(extra)])
    )
  }
}

/**
 * Where the API's errors are shown, for `formErrorsFrom`: each field's
 * pointers and words.
 * @param {import('./reference-list-catalogue.js').ReferenceListPage} page
 */
export function apiFieldsFor(page) {
  return Object.fromEntries(
    fieldsFor(page).flatMap(({ id, pointers, messages }) =>
      pointers.map((pointer) => [pointer, { id, messages }])
    )
  )
}
