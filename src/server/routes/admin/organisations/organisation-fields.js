import { textRule, choiceRule } from '../admin-form.js'

/**
 * The questions about an organisation (UI-PAGES.md section 6.2): each field's
 * words, how its answer is checked, and where the API's errors about it are
 * shown. The add page asks all of them, and each change page asks one.
 */

export const noParent = 'none'

const maxNameLength = 200
const maxDescriptionLength = 2000
const maxAddressLength = 2048
const personalDataHint =
  'Do not include personal data or anything above OFFICIAL'
const parentMessage = 'Select the parent organisation, or select None'
const parentLabel = 'Parent organisation'
const typeMessage = 'Select the type of organisation'
// The API's own rule for a web address (BQ24): `https` or `http`, an ASCII
// host, and no spaces. A test compares it with the pinned contract's
export const webAddressPattern =
  /^https?:\/\/[A-Za-z0-9.-]+(:[0-9]{1,5})?([/?#][\x21-\x7E]*)?$/

const attributePointer = (name) => `/data/attributes/${name}`
const relationshipPointers = (name) => [
  `/data/relationships/${name}`,
  `/data/relationships/${name}/data`
]

/**
 * Each field, in the order the add page asks them.
 * - `id`: the form field's name and the element's ID, and the API's member
 * - `slug`: the end of the change page's address
 * - `label`: the add page's label; `question`: the change page's heading;
 * `summaryKey`: the row's name on the organisation's page
 * - `control`: how it is asked
 * - `pointers` and `messages`: where the API's errors about it are shown, and
 * the words for each code. `REQUIRED`, `TOO_LONG` and `INVALID_URI` are the
 * words of the page's own checks too
 */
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

/**
 * The field a change page's address names.
 * @param {string} slug
 * @returns {typeof organisationFields[number]|undefined}
 */
export function fieldForSlug(slug) {
  return organisationFields.find((field) => field.slug === slug)
}

/**
 * How each answer is checked, with the allow-lists the page offered: the
 * organisation types and the organisations that could be a parent.
 * @param {object} choices
 * @param {string[]} choices.typeCodes
 * @param {string[]} choices.organisationIds
 * @returns {Record<string, import('joi').Schema>}
 */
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

/**
 * Where the API's errors are shown, for `formErrorsFrom`: each field's
 * pointers, its words and what the words' placeholders stand for.
 * @param {string[]} fieldIds - the fields on the page
 * @param {Record<string, string>} [values] - the placeholders' values, such as
 * the organisation's own name
 * @returns {Record<string, { id: string, messages: Record<string, string>, values: Record<string, string> }>}
 */
export function apiFieldsFor(fieldIds, values = {}) {
  return Object.fromEntries(
    organisationFields
      .filter(({ id }) => fieldIds.includes(id))
      .flatMap(({ id, pointers, messages }) =>
        pointers.map((pointer) => [pointer, { id, messages, values }])
      )
  )
}
