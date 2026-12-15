import {
  choiceRule,
  textRule
} from '#/server/common/helpers/forms/form-checks.js'

const maxTitleLength = 200
const maxDescriptionLength = 2000
const organisationMessage = 'Select the organisation that owns the data asset'
const personalDataHint =
  'do not include personal data or anything above OFFICIAL'

const attributePointer = (name) => `/data/attributes/${name}`
const relationshipPointers = (name) => [
  `/data/relationships/${name}`,
  `/data/relationships/${name}/data`
]

export const createFields = [
  {
    id: 'titleName',
    label: 'Title',
    hint: 'Use a name people will recognise, for example Animal Movement',
    control: 'text',
    classes: 'govuk-!-width-full',
    pointers: [attributePointer('titleName')],
    messages: {
      REQUIRED: 'Enter a title',
      TOO_LONG: 'Title must be 200 characters or fewer',
      TITLE_NAME_IN_USE: 'A data asset with this title already exists'
    }
  },
  {
    id: 'description',
    label: 'Description',
    hint: `Say what data it contains, why it exists and how it can be used – ${personalDataHint}`,
    control: 'characterCount',
    maxLength: maxDescriptionLength,
    pointers: [attributePointer('description')],
    messages: {
      REQUIRED: 'Enter a description',
      TOO_LONG: 'Description must be 2,000 characters or fewer'
    }
  },
  {
    id: 'organisation',
    label: 'Which organisation owns it?',
    hint: 'You cannot change this after you create the data asset',
    control: 'radios',
    pointers: relationshipPointers('organisation'),
    messages: {
      REQUIRED: organisationMessage,
      UNKNOWN_ORGANISATION: organisationMessage
    }
  }
]

export const createFieldIds = createFields.map(({ id }) => id)

const messagesOf = Object.fromEntries(
  createFields.map(({ id, messages }) => [id, messages])
)

export function createRules(organisationIds) {
  return {
    titleName: textRule({
      isRequired: true,
      requiredMessage: messagesOf.titleName.REQUIRED,
      max: maxTitleLength,
      tooLongMessage: messagesOf.titleName.TOO_LONG
    }),
    description: textRule({
      isRequired: true,
      requiredMessage: messagesOf.description.REQUIRED,
      max: maxDescriptionLength,
      tooLongMessage: messagesOf.description.TOO_LONG
    }),
    organisation: choiceRule(organisationIds, organisationMessage)
  }
}

export function createApiFields() {
  return Object.fromEntries(
    createFields.flatMap(({ id, pointers, messages }) =>
      pointers.map((pointer) => [pointer, { id, messages }])
    )
  )
}
