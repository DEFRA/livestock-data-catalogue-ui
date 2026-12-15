import {
  textRule,
  choiceRule
} from '#/server/common/helpers/forms/form-checks.js'

const maxNameLength = 200
const maxDescriptionLength = 2000
const personalDataHint =
  'Do not include personal data or anything above OFFICIAL'
const organisationMessage = 'Select the organisation'

const attributePointer = (name) => `/data/attributes/${name}`

export const deliveryGroupFields = [
  {
    id: 'name',
    slug: 'name',
    summaryKey: 'Name',
    label: 'Name',
    question: 'Delivery group name',
    control: 'text',
    pointers: [attributePointer('name')],
    messages: {
      REQUIRED: "Enter the delivery group's name",
      TOO_LONG: 'Name must be 200 characters or fewer',
      NAME_IN_USE: 'A delivery group with this name already exists'
    }
  },
  {
    id: 'organisation',
    summaryKey: 'Organisation',
    label: 'Which organisation is it in?',
    control: 'radios',
    pointers: [
      '/data/relationships/organisation',
      '/data/relationships/organisation/data'
    ],
    messages: {
      REQUIRED: organisationMessage,
      UNKNOWN_ORGANISATION: organisationMessage
    }
  },
  {
    id: 'description',
    slug: 'description',
    summaryKey: 'Description',
    label: 'Description (optional)',
    question: 'Description of the delivery group (optional)',
    hint: personalDataHint,
    control: 'characterCount',
    maxLength: maxDescriptionLength,
    pointers: [attributePointer('description')],
    messages: { TOO_LONG: 'Description must be 2,000 characters or fewer' }
  }
]

export const deliveryGroupFieldIds = deliveryGroupFields.map(({ id }) => id)

export const changeableFields = deliveryGroupFields.filter(
  ({ slug }) => slug !== undefined
)

const messagesOf = Object.fromEntries(
  deliveryGroupFields.map(({ id, messages }) => [id, messages])
)

export function deliveryGroupRules(organisationIds) {
  return {
    name: textRule({
      isRequired: true,
      requiredMessage: messagesOf.name.REQUIRED,
      max: maxNameLength,
      tooLongMessage: messagesOf.name.TOO_LONG
    }),
    organisation: choiceRule(organisationIds, organisationMessage),
    description: textRule({
      max: maxDescriptionLength,
      tooLongMessage: messagesOf.description.TOO_LONG
    })
  }
}

export function apiFieldsFor(fieldIds) {
  return Object.fromEntries(
    deliveryGroupFields
      .filter(({ id }) => fieldIds.includes(id))
      .flatMap(({ id, pointers, messages }) =>
        pointers.map((pointer) => [pointer, { id, messages }])
      )
  )
}
