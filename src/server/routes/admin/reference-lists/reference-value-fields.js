import {
  maxReferenceCodeLength,
  referenceCodePattern
} from '#/server/common/helpers/catalogue-api/path-patterns.js'
import {
  textRule,
  webAddressPattern
} from '#/server/common/helpers/forms/form-checks.js'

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

export function fieldsFor(page) {
  return [
    codeField,
    nameField,
    ...(page.hasDescription ? [descriptionField] : []),
    ...page.extras.map(extraField)
  ]
}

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

export function apiFieldsFor(page) {
  return Object.fromEntries(
    fieldsFor(page).flatMap(({ id, pointers, messages }) =>
      pointers.map((pointer) => [pointer, { id, messages }])
    )
  )
}
