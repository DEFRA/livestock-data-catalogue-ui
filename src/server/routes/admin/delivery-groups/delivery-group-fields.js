import {
  textRule,
  choiceRule
} from '#/server/common/helpers/forms/form-checks.js'

/**
 * The questions about a delivery group (UI-PAGES.md section 6.3): each field's
 * words, how its answer is checked, and where the API's errors about it are
 * shown. The add page asks all of them. A change page asks the name or the
 * description: a delivery group's organisation never changes (S04).
 */

const maxNameLength = 200
const maxDescriptionLength = 2000
const personalDataHint =
  'Do not include personal data or anything above OFFICIAL'
const organisationMessage = 'Select the organisation'

const attributePointer = (name) => `/data/attributes/${name}`

/**
 * Each field, in the order the add page asks them.
 * - `id`: the form field's name and the element's ID, and the API's member
 * - `slug`: the end of the change page's address, for a field that can change
 * - `label`: the add page's label; `question`: the change page's heading;
 * `summaryKey`: the row's name on the delivery group's page
 * - `control`: how it is asked
 * - `pointers` and `messages`: where the API's errors about it are shown, and
 * the words for each code. `REQUIRED` and `TOO_LONG` are the words of the
 * page's own checks too
 */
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

/** The fields a change page can ask: every one but the organisation */
export const changeableFields = deliveryGroupFields.filter(
  ({ slug }) => slug !== undefined
)

const messagesOf = Object.fromEntries(
  deliveryGroupFields.map(({ id, messages }) => [id, messages])
)

/**
 * How each answer is checked, with the allow-list the page offered: the
 * organisations.
 * @param {string[]} organisationIds
 * @returns {Record<string, import('joi').Schema>}
 */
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

/**
 * Where the API's errors are shown, for `formErrorsFrom`: each field's
 * pointers and words.
 * @param {string[]} fieldIds - the fields on the page
 * @returns {Record<string, { id: string, messages: Record<string, string> }>}
 */
export function apiFieldsFor(fieldIds) {
  return Object.fromEntries(
    deliveryGroupFields
      .filter(({ id }) => fieldIds.includes(id))
      .flatMap(({ id, pointers, messages }) =>
        pointers.map((pointer) => [pointer, { id, messages }])
      )
  )
}
