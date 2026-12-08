import { buildNavigation } from './build-navigation.js'

function mockRequest(options) {
  return { ...options }
}

describe('#buildNavigation', () => {
  test('Should have no links for a user who is not signed in, because every page they lead to needs sign-in', () => {
    expect(
      buildNavigation(
        mockRequest({ path: '/cookies', auth: { isAuthenticated: false } })
      )
    ).toEqual([])
  })

  test('Should have no links when the request has no sign-in details', () => {
    expect(buildNavigation(mockRequest({ path: '/cookies' }))).toEqual([])
    expect(buildNavigation()).toEqual([])
  })

  test('Should add a Sign out link for a signed-in user', () => {
    expect(
      buildNavigation(
        mockRequest({ path: '/', auth: { isAuthenticated: true } })
      )
    ).toEqual([
      {
        text: 'Sign out',
        href: '/auth/sign-out'
      }
    ])
  })

  test('Should not link to a page that does not exist', () => {
    const navigation = buildNavigation(
      mockRequest({ path: '/', auth: { isAuthenticated: true } })
    )

    expect(navigation.map(({ href }) => href)).not.toContain('/about')
  })
})
