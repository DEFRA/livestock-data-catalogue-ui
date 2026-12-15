import {
  textRule,
  choiceRule,
  webAddressPattern
} from '#/server/common/helpers/forms/form-checks.js'

export { webAddressPattern }

export const noParent = 'none'

const maxNameLength = 200
const maxDescriptionLength = 2000
const maxAddressLength = 2048
const personalDataHint =
  'Do not include personal data or anything above OFFICIAL'
const parentMessage = 'Select the parent organisation, or select None'
const parentLabel = 'Parent organisation'
const typeMessage = 'Select the type of organisation'

const attributePointer = (name) => `/data/attributes/${name}`
const relationshipPointers = (name) => [
  `/data/relationships/${name}`,
  `/data/relationships/${name}/data`
]

export const organisationFields = [
  {
    id: 'name',
    slug: 'name',
    summaryKey: 'Name',
    label: 'Name',
    question: 'Organisation name',
    control: 'text',
    pointers: [attributePointer('name')],
    messages: {
      REQUIRED: "Enter the organisation's name",
      TOO_LONG: 'Name must be 200 characters or fewer',
      NAME_IN_USE: 'An organisation with this name already exists'
    }
  },
  {
    id: 'abbreviatedName',
    slug: 'abbreviated-name',
    summaryKey: 'Abbreviated name',
    label: 'Abbreviated name (optional)',
    question: 'Abbreviated name of the organisation (optional)',
    control: 'text',
    hasSpellcheck: false,
    pointers: [attributePointer('abbreviatedName')],
    messages: { TOO_LONG: 'Abbreviated name must be 200 characters or fewer' }
  },
  {
    id: 'organisationType',
    slug: 'type',
    summaryKey: 'Type',
    label: 'Type',
    question: 'Type of organisation',
    control: 'radios',
    pointers: relationshipPointers('organisationType'),
    messages: { REQUIRED: typeMessage, UNKNOWN_CODE: typeMessage }
  },
  {
    id: 'parentOrganisation',
    slug: 'parent',
    summaryKey: parentLabel,
    label: parentLabel,
    question: parentLabel,
    control: 'radios',
    pointers: relationshipPointers('parentOrganisation'),
    messages: {
      REQUIRED: parentMessage,
      UNKNOWN_PARENT_ORGANISATION: parentMessage,
      CIRCULAR_HIERARCHY:
        '{organisation} cannot be under itself or an organisation below it'
    }
  },
  {
    id: 'websiteReference',
    slug: 'website',
    summaryKey: 'Website',
    label: 'Website (optional)',
    question: 'Organisation website (optional)',
    hint: 'For example, https://www.example.com',
    control: 'text',
    hasSpellcheck: false,
    pointers: [attributePointer('websiteReference')],
    messages: {
      TOO_LONG: 'Website address must be 2,048 characters or fewer',
      INVALID_URI:
        'Enter the website address in the correct format, like https://www.example.com'
    }
  },
  {
    id: 'description',
    slug: 'description',
    summaryKey: 'Description',
    label: 'Description (optional)',
    question: 'Description of the organisation (optional)',
    hint: personalDataHint,
    control: 'characterCount',
    maxLength: maxDescriptionLength,
    pointers: [attributePointer('description')],
    messages: { TOO_LONG: 'Description must be 2,000 characters or fewer' }
  }
]

export const organisationFieldIds = organisationFields.map(({ id }) => id)

const messagesOf = Object.fromEntries(
  organisationFields.map(({ id, messages }) => [id, messages])
)

export function fieldForSlug(slug) {
  return organisationFields.find((field) => field.slug === slug)
}

export function organisationRules({ typeCodes, organisationIds }) {
  return {
    name: textRule({
      isRequired: true,
      requiredMessage: messagesOf.name.REQUIRED,
      max: maxNameLength,
      tooLongMessage: messagesOf.name.TOO_LONG
    }),
    abbreviatedName: textRule({
      max: maxNameLength,
      tooLongMessage: messagesOf.abbreviatedName.TOO_LONG
    }),
    organisationType: choiceRule(typeCodes, typeMessage),
    parentOrganisation: choiceRule(
      [noParent, ...organisationIds],
      parentMessage
    ),
    websiteReference: textRule({
      max: maxAddressLength,
      tooLongMessage: messagesOf.websiteReference.TOO_LONG
    })
      .pattern(webAddressPattern)
      .messages({
        'string.pattern.base': messagesOf.websiteReference.INVALID_URI
      }),
    description: textRule({
      max: maxDescriptionLength,
      tooLongMessage: messagesOf.description.TOO_LONG
    })
  }
}

export function apiFieldsFor(fieldIds, values = {}) {
  return Object.fromEntries(
    organisationFields
      .filter(({ id }) => fieldIds.includes(id))
      .flatMap(({ id, pointers, messages }) =>
        pointers.map((pointer) => [pointer, { id, messages, values }])
      )
  )
}
