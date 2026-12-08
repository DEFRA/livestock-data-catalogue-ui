import {
  brokerAddressPattern,
  httpsAddressPattern,
  textRule,
  webAddressPattern
} from '#/server/common/helpers/forms/form-checks.js'
import { textField } from './text-field.js'

/**
 * A question answered with an address (UI-PAGES.md sections 1 and 5.7), in a
 * box that is not spell-checked. It is a text answer that must also be an
 * address the API accepts (BQ24), so the UI never refuses what the API accepts
 * and never sends what it would refuse:
 * - `web`: `https` or `http`
 * - `broker`: the same, and `amqps`, `amqp`, `mqtts`, `mqtt` or `kafka`
 * - `https`: `https` only, for a related resource outside the catalogue (BQ20)
 *
 * Only an `https` address is ever shown as a link (UD19, see
 * `isHttpsAddress`); the address is saved and shown as text.
 */

export const addressKinds = Object.freeze({
  web: 'web',
  broker: 'broker',
  https: 'https'
})

/** The data model's limit for an address, in characters */
export const maxAddressLength = 2048

const patterns = {
  [addressKinds.web]: webAddressPattern,
  [addressKinds.broker]: brokerAddressPattern,
  [addressKinds.https]: httpsAddressPattern
}

export const addressField = {
  ...textField,

  rule: (field) =>
    textRule({
      isRequired: field.isRequired,
      requiredMessage: field.messages.REQUIRED,
      max: maxAddressLength,
      tooLongMessage: field.messages.TOO_LONG
    })
      .pattern(patterns[field.addressKind])
      .messages({ 'string.pattern.base': field.messages.INVALID_URI })
}
