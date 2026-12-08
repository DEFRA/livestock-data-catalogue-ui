import Joi from 'joi'

/**
 * Checking a form's answers, and showing them back, the GOV.UK way
 * (UI-PAGES.md section 1): each answer is checked against what the page
 * allows, every problem is found at once, and the page is shown again with an
 * error summary, a message on each field and the user's own answers kept.
 */

/**
 * The structural check of one field in a form's payload: text, possibly
 * empty. What the answer may be is checked by `textRule` and `choiceRule`,
 * with the words the user sees. A field of any other shape (a list, for
 * example) is refused before anything else.
 */
export const formField = Joi.string().allow('')

/**
 * The API's own rule for a web address (BQ24): `https` or `http`, an ASCII
 * host, and no spaces. A test compares it with the pinned contract's.
 */
export const webAddressPattern =
  /^https?:\/\/[A-Za-z0-9.-]+(:[0-9]{1,5})?([/?#][\x21-\x7E]*)?$/

/**
 * The API's own rule for the address of a related resource outside the
 * catalogue (BQ20): `https` only, with the same rules on the host and
 * characters as any other address. A test compares it with the pinned
 * contract's.
 */
export const httpsAddressPattern =
  /^https:\/\/[A-Za-z0-9.-]+(:[0-9]{1,5})?([/?#][\x21-\x7E]*)?$/

/**
 * The API's own rule for a message broker's address (BQ24): as a web address,
 * and also `amqps`, `amqp`, `mqtts`, `mqtt` or `kafka`. A test compares it with
 * the pinned contract's.
 */
export const brokerAddressPattern =
  /^(https?|amqps?|mqtts?|kafka):\/\/[A-Za-z0-9.-]+(:[0-9]{1,5})?([/?#][\x21-\x7E]*)?$/

/**
 * The revision a change page was opened at, kept in a hidden field and sent
 * back as `If-Match` (UD6): a whole number from 1, of at most 15 digits.
 */
export const revisionField = Joi.string()
  .pattern(/^[1-9]\d{0,14}$/)
  .required()

// A browser sends a line break in a text box as `\r\n` (or, in old ones, `\r`),
// but the API counts and keeps it as `\n`, and so does the character count
const lineBreakPattern = /\r\n?/g

/**
 * The rule for an answer typed in a box.
 * @param {object} options
 * @param {boolean} [options.isRequired]
 * @param {string} [options.requiredMessage] - for an answer that is missing
 * @param {number} options.max - the most characters, after trimming and after
 * a browser's line breaks (`\r\n`) are made `\n`, as the API counts them
 * @param {string} options.tooLongMessage
 * @returns {import('joi').StringSchema}
 */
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

/**
 * The rule for an answer chosen from radios: one of the values the page
 * offered, and nothing else. A page that offered nothing allows nothing.
 * @param {string[]} allowed
 * @param {string} message - for no answer, and for an answer that isn't allowed
 * @returns {import('joi').StringSchema}
 */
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

/**
 * @typedef {object} FormErrors
 * @property {{ text: string, href: string }[]} errorSummary - for the GOV.UK
 * error summary
 * @property {Record<string, { text: string }>} fieldErrors - for each field's
 * error message, by the field's ID
 */

/**
 * Checks a form's answers.
 * @param {Record<string, import('joi').Schema>} rules - one for each field
 * @param {Record<string, string>} payload - what the form sent, already
 * checked to have only the page's fields
 * @param {string[]} fieldOrder - the fields in the order the page shows them,
 * which is the order of the error summary
 * @returns {{ values: Record<string, string>, formErrors: FormErrors|null }}
 * `values` are the answers trimmed, when there are no errors
 */
export function checkForm(rules, payload, fieldOrder) {
  const { value, error } = Joi.object(rules).validate(payload, {
    abortEarly: false
  })
  if (!error) {
    return { values: value, formErrors: null }
  }

  // One message for each field: the first problem is the one to fix first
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
