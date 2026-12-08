import { createServer } from '#/server/server.js'
import { navigationItems, signOutItem } from './navigation-items.js'

describe('#navigationItems', () => {
  let server

  beforeAll(async () => {
    server = await createServer()
    await server.initialize()
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  test('Should link every page that is built to a route that exists, so the navigation never links to Page not found', () => {
    const getPaths = new Set(
      server
        .table()
        .filter(({ method }) => method === 'get')
        .map(({ path }) => path)
    )

    for (const { href } of navigationItems.filter(({ isBuilt }) => isBuilt)) {
      expect(getPaths.has(href)).toBe(true)
    }
  })

  test('Should have turned on the links to the pages that are built, and no link to a page that is not', () => {
    expect(
      navigationItems.filter(({ isBuilt }) => isBuilt).map(({ text }) => text)
    ).toEqual(['Data assets', 'Your data assets', 'Manage the catalogue'])
  })

  test('Should link only to addresses with no parameters, in lower case', () => {
    for (const { href } of navigationItems) {
      expect(href).toMatch(/^\/[a-z-]+(?:\/[a-z-]+)*$/)
    }
  })

  test('Should name the links as the pages plan does', () => {
    expect(navigationItems.map(({ text, href }) => [text, href])).toEqual([
      ['Data assets', '/data-assets'],
      ['Your data assets', '/manage/data-assets'],
      ['Manage the catalogue', '/admin']
    ])
  })

  test('Should have Sign out go to the page with the button, because signing out is a POST', () => {
    expect(signOutItem).toEqual({ text: 'Sign out', href: '/auth/sign-out' })
    expect(Object.isFrozen(signOutItem)).toBe(true)
  })

  test('Should show every item to a user whose capabilities allow it, and an item that nobody can see is a mistake', () => {
    const everyone = {
      canManageDataAssets: true,
      canCreateDataAssets: true,
      canAdministerCatalogue: true
    }

    for (const item of navigationItems) {
      expect(item.isVisibleTo(everyone)).toBe(true)
    }
  })
})
