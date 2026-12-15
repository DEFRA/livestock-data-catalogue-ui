import Joi from 'joi'

export const formField = Joi.string().allow('')

export const webAddressPattern =
  /^https?:\/\/[A-Za-z0-9.-]+(:[0-9]{1,5})?([/?#][\x21-\x7E]*)?$/

export const httpsAddressPattern =
  /^https:\/\/[A-Za-z0-9.-]+(:[0-9]{1,5})?([/?#][\x21-\x7E]*)?$/

export const brokerAddressPattern =
  /^(https?|amqps?|mqtts?|kafka):\/\/[A-Za-z0-9.-]+(:[0-9]{1,5})?([/?#][\x21-\x7E]*)?$/

export const revisionField = Joi.string()
  .pattern(/^[1-9]\d{0,14}$/)
  .required()

const lineBreakPattern = /\r\n?/g

export function textRule({
  isRequired = false,
  requiredMessage,
  max,
  tooLongMessage
}) {
  const rule = Joi.string()
    .replace(lineBreakPattern, '\n')
    .trim()
    .max(max)
    .messages({ 'string.max': tooLongMessage })

  return isRequired
    ? rule.required().messages({
        'string.empty': requiredMessage,
        'any.required': requiredMessage
      })
    : rule.allow('')
}

export function choiceRule(allowed, message) {
  const offered = new Set(allowed)

  return Joi.string()
    .required()
    .custom((value, helpers) =>
      offered.has(value) ? value : helpers.error('choice.notOffered')
    )
    .messages({
      'any.required': message,
      'choice.notOffered': message,
      'string.empty': message
    })
}

export function checkForm(rules, payload, fieldOrder) {
  const { value, error } = Joi.object(rules).validate(payload, {
    abortEarly: false
  })
  if (!error) {
    return { values: value, formErrors: null }
  }

  const messages = new Map()
  for (const { path, message } of error.details) {
    if (!messages.has(path[0])) {
      messages.set(path[0], message)
    }
  }
  const fields = fieldOrder.filter((field) => messages.has(field))

  return {
    values: payload,
    formErrors: {
      errorSummary: fields.map((field) => ({
        text: messages.get(field),
        href: `#${field}`
      })),
      fieldErrors: Object.fromEntries(
        fields.map((field) => [field, { text: messages.get(field) }])
      )
    }
  }
}
