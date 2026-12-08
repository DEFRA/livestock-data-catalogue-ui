import { describeCapabilities } from '#/server/common/helpers/catalogue-api/capabilities.js'
import { buildNavigation } from './build-navigation.js'
import { navigationItems } from './navigation-items.js'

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

  test('Should add the pages that are built for everyone, and a Sign out link, for a signed-in user', () => {
    expect(
      buildNavigation(
        mockRequest({ path: '/', auth: { isAuthenticated: true } })
      )
    ).toEqual([
      {
        text: 'Data assets',
        href: '/data-assets'
      },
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

  describe('With the links of the catalogue pages', () => {
    // Every page built, as a later pull request will have them
    const builtItems = navigationItems.map((item) => ({
      ...item,
      isBuilt: true
    }))
    const dataAssets = { text: 'Data assets', href: '/data-assets' }
    const yourDataAssets = {
      text: 'Your data assets',
      href: '/manage/data-assets'
    }
    const manage = { text: 'Manage the catalogue', href: '/admin' }
    const signOut = { text: 'Sign out', href: '/auth/sign-out' }

    function signedInRequest(roles) {
      return mockRequest({
        auth: { isAuthenticated: true },
        app: { userCapabilities: describeCapabilities(roles) }
      })
    }

    test.each([
      ['a catalogue user', ['CatalogueUser'], [dataAssets, signOut]],
      [
        'a data steward',
        ['DataSteward'],
        [dataAssets, yourDataAssets, signOut]
      ],
      [
        'an administrator',
        ['Administrator'],
        [dataAssets, yourDataAssets, manage, signOut]
      ],
      [
        'someone with both roles',
        ['DataSteward', 'Administrator'],
        [dataAssets, yourDataAssets, manage, signOut]
      ],
      ['the reserved DataOwner role', ['DataOwner'], [dataAssets, signOut]],
      ['a user with no roles', [], [dataAssets, signOut]]
    ])(
      'Should show %s only what their roles from the API allow',
      (_scenario, roles, expected) => {
        expect(buildNavigation(signedInRequest(roles), builtItems)).toEqual(
          expected
        )
      }
    )

    test('Should show "Your data assets" only when the API allows it', () => {
      const texts = (roles) =>
        buildNavigation(signedInRequest(roles), builtItems).map(
          ({ text }) => text
        )

      expect(texts(['CatalogueUser'])).not.toContain('Your data assets')
      expect(texts(['DataSteward'])).toContain('Your data assets')
      expect(texts(['Administrator'])).toContain('Your data assets')
    })

    test('Should show only what everyone may see when the capabilities have not been read', () => {
      const request = mockRequest({ auth: { isAuthenticated: true } })

      expect(buildNavigation(request, builtItems)).toEqual([
        dataAssets,
        signOut
      ])
    })

    test('Should show nothing to someone who is not signed in, whatever is built', () => {
      expect(
        buildNavigation(
          mockRequest({
            auth: { isAuthenticated: false },
            app: { userCapabilities: describeCapabilities(['Administrator']) }
          }),
          builtItems
        )
      ).toEqual([])
    })

    test('Should never show a link to a page that is not built', () => {
      const unbuilt = builtItems.map((item) => ({ ...item, isBuilt: false }))

      expect(
        buildNavigation(signedInRequest(['Administrator']), unbuilt)
      ).toEqual([signOut])
    })

    test('Should show a page a later pull request adds, in order, before Sign out', () => {
      const added = {
        text: 'Fake new page',
        href: '/fake-new-page',
        isBuilt: true,
        isVisibleTo: () => true
      }

      expect(
        buildNavigation(signedInRequest(['CatalogueUser']), [
          ...builtItems,
          added
        ]).map(({ text }) => text)
      ).toEqual(['Data assets', 'Fake new page', 'Sign out'])
    })

    test('Should give links that are only text and an address, so a template cannot reach the rules', () => {
      for (const link of buildNavigation(
        signedInRequest(['Administrator']),
        builtItems
      )) {
        expect(Object.keys(link).sort()).toEqual(['href', 'text'])
      }
    })
  })
})
