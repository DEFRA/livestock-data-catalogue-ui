import {
  brokerAddressPattern,
  httpsAddressPattern,
  textRule,
  webAddressPattern
} from '#/server/common/helpers/forms/form-checks.js'
import { textField } from './text-field.js'

export const addressKinds = Object.freeze({
  web: 'web',
  broker: 'broker',
  https: 'https'
})

export const maxAddressLength = 2048

export const credentialsMessage =
  'Remove keys, tokens and passwords from the address'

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
