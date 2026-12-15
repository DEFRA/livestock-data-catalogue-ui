import { capitalised } from '#/server/common/helpers/format-values.js'

export const personalDataHint =
  'do not include personal data or anything above OFFICIAL'

const maxDescriptionLength = 2000
const maxNameLength = 200

function completeField(field) {
  return {
    ...field,
    id: field.member,
    isRequired: Boolean(field.messages?.REQUIRED)
  }
}

export function defineQuestion({ fields, ...page }) {
  return { ...page, fields: fields.map(completeField) }
}

export function singleQuestion({ field, ...page }) {
  return defineQuestion({
    ...page,
    fields: [{ ...field, question: page.heading }]
  })
}

export function textMessages({ name, max, required }) {
  return {
    ...(required ? { REQUIRED: required } : {}),
    TOO_LONG: `${name} must be ${max.toLocaleString('en-GB')} characters or fewer`
  }
}

export function descriptionField({ member, hint, required, name }) {
  return {
    type: 'text',
    control: 'characterCount',
    member,
    maxLength: maxDescriptionLength,
    hint: `${hint} – ${personalDataHint}`,
    messages: textMessages({ name, max: maxDescriptionLength, required })
  }
}

export function shortTextField({
  member,
  name,
  required,
  max = maxNameLength,
  ...field
}) {
  return {
    type: 'text',
    member,
    maxLength: max,
    ...field,
    messages: {
      ...textMessages({ name, max, required }),
      ...field.messages
    }
  }
}

export function chooseMessages(message) {
  return { REQUIRED: message, UNKNOWN_CODE: message }
}

export function dateMessages(dateName, isRequired) {
  const realDate = `${capitalised(dateName)} must be a real date`

  return {
    ...(isRequired ? { REQUIRED: `Enter ${dateName}` } : {}),
    NOT_A_DATE: realDate,
    NOT_A_REAL_DATE: realDate
  }
}
