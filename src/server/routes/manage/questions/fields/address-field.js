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

/**
 * The words of the answer for an address with a key, a token or a password in
 * it. A page can give its own `CREDENTIALS` message.
 */
export const credentialsMessage =
  'Remove keys, tokens and passwords from the address'

// The names of the parameters that carry a credential, as they are written
// with the `-` and `_` taken out and in lower case (so `API-Key` and `api_key`
// are `apikey`)
const credentialParameters = new Set([
  'token',
  'accesstoken',
  'key',
  'apikey',
  'sig',
  'signature',
  'sas',
  'password',
  'secret',
  'code'
])
const separators = /[-_]/g

function isCredentialName(name) {
  return credentialParameters.has(name.toLowerCase().replaceAll(separators, ''))
}

/**
 * Whether an address has a parameter in its query, or in its fragment when that
 * is written as parameters, that is named for a credential. An address is saved
 * and shown to everyone who can see the data asset, so a link copied with a key
 * in it must not be kept (the hint says so, and this is the check).
 * @param {string} address - one that has already passed the address pattern
 * @returns {boolean}
 */
export function hasCredentialParameter(address) {
  const url = URL.parse(address)
  if (url === null) {
    return false
  }

  const fragment = url.hash.slice(1)
  const names = [
    ...url.searchParams.keys(),
    ...(fragment.includes('=') ? new URLSearchParams(fragment).keys() : [])
  ]
  return names.some(isCredentialName)
}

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
      .custom((value, helpers) =>
        hasCredentialParameter(value)
          ? helpers.error('address.credentials')
          : value
      )
      .messages({
        'string.pattern.base': field.messages.INVALID_URI,
        'address.credentials': field.messages.CREDENTIALS ?? credentialsMessage
      })
}
