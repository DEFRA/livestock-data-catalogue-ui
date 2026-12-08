import { entraDiscoveryUri, entraScope } from './entra.js'

const fakeApiClientId = '00000000-0000-0000-0000-00000000000c'

describe('#entraScope', () => {
  test('asks for the backend API scope first, built from the API registration', () => {
    const scopes = entraScope(fakeApiClientId, 'access_as_user').split(' ')

    expect(scopes[0]).toBe(`api://${fakeApiClientId}/access_as_user`)
  })

  test('keeps offline_access, so Entra ID issues a refresh token', () => {
    expect(entraScope(fakeApiClientId, 'access_as_user').split(' ')).toEqual([
      `api://${fakeApiClientId}/access_as_user`,
      'openid',
      'profile',
      'email',
      'offline_access',
      'user.read'
    ])
  })
})

describe('#entraDiscoveryUri', () => {
  test('encodes the tenant ID in the address', () => {
    expect(entraDiscoveryUri('a/b')).toBe(
      'https://login.microsoftonline.com/a%2Fb/v2.0/.well-known/openid-configuration'
    )
  })
})
