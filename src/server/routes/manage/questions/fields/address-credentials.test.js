import { checkForm } from '#/server/common/helpers/forms/form-checks.js'
import {
  addressField,
  addressKinds,
  credentialsMessage,
  hasCredentialParameter
} from './address-field.js'

/**
 * An address with a key, a token or a password in it is refused (UI-PAGES.md
 * section 1): an address is saved and shown to everyone who can see the data
 * asset, so a link copied with a credential in it must not be kept.
 */

const field = (addressKind, messages = {}) => ({
  type: 'address',
  addressKind,
  id: 'address',
  member: 'address',
  isRequired: false,
  messages: {
    INVALID_URI: 'Enter an address',
    TOO_LONG: 'Address must be 2,048 characters or fewer',
    ...messages
  }
})

function check(addressKind, address, messages) {
  const target = field(addressKind, messages)
  return checkForm(
    { address: addressField.rule(target) },
    { address: addressField.read(target, { address }) },
    ['address']
  )
}

describe('#hasCredentialParameter', () => {
  test.each([
    'token',
    'access_token',
    'Access-Token',
    'key',
    'KEY',
    'api_key',
    'apikey',
    'API-Key',
    'sig',
    'signature',
    'sas',
    'password',
    'secret',
    'code'
  ])('Should find a query parameter named %s', (name) => {
    expect(
      hasCredentialParameter(`https://a.example.gov.uk/r?x=1&${name}=abc`)
    ).toBe(true)
  })

  test('Should find a credential written as parameters in the fragment', () => {
    expect(
      hasCredentialParameter('https://a.example.gov.uk/r#access_token=abc&x=1')
    ).toBe(true)
  })

  test.each([
    ['no query', 'https://a.example.gov.uk/reports'],
    ['other parameters', 'https://a.example.gov.uk/r?page=2&id=7&sort=name'],
    [
      'names that only contain one',
      'https://a.example.gov.uk/r?tokenizer=1&keyword=x&codes=1&keys=2'
    ],
    [
      'a credential name only in the path',
      'https://a.example.gov.uk/token/key?x=1'
    ],
    ['a fragment that is not parameters', 'https://a.example.gov.uk/r#token'],
    ['a value that is not an address', 'not an address']
  ])('Should accept %s', (_name, address) => {
    expect(hasCredentialParameter(address)).toBe(false)
  })
})

describe('The address kinds refuse a credential in the address', () => {
  test.each([
    [addressKinds.https, 'https://a.example.gov.uk/r?token=abc'],
    [addressKinds.web, 'http://a.example.gov.uk/r?api_key=abc'],
    [addressKinds.web, 'https://a.example.gov.uk/r?x=1&Signature=abc'],
    [addressKinds.broker, 'amqps://broker.example.gov.uk:5671/?password=abc'],
    [addressKinds.broker, 'kafka://broker.example.gov.uk/?sas=abc']
  ])('Should refuse %s %s, with a clear message', (kind, address) => {
    const { formErrors } = check(kind, address)

    expect(formErrors.fieldErrors.address.text).toBe(
      'Remove keys, tokens and passwords from the address'
    )
    expect(credentialsMessage).toBe(
      'Remove keys, tokens and passwords from the address'
    )
  })

  test("Should use the page's own message when it gives one", () => {
    const { formErrors } = check(
      addressKinds.https,
      'https://a.example.gov.uk/r?secret=abc',
      { CREDENTIALS: 'Take the secret out of the address' }
    )

    expect(formErrors.fieldErrors.address.text).toBe(
      'Take the secret out of the address'
    )
  })

  test('Should say the address is in the wrong format, not that it has a credential, when it is not an address at all', () => {
    const { formErrors } = check(addressKinds.https, 'token=abc')

    expect(formErrors.fieldErrors.address.text).toBe('Enter an address')
  })

  test.each([
    [addressKinds.https, 'https://a.example.gov.uk/r?page=2'],
    [addressKinds.web, 'http://a.example.gov.uk/r'],
    [addressKinds.broker, 'amqps://broker.example.gov.uk:5671']
  ])('Should still accept %s %s, and a blank one', (kind, address) => {
    expect(check(kind, address).formErrors).toBeNull()
    expect(check(kind, '').formErrors).toBeNull()
  })
})
