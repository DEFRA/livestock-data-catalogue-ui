import { createServer } from '#/server/server.js'
import { statusCodes } from '#/server/common/constants/status-codes.js'
import { restrictedPlugin } from '#/server/common/helpers/route-options.js'
import { managerOptions } from '#/server/routes/manage/manage-route.js'
import { createBrowser } from '#/test-helpers/browser.js'
import { stubBackend } from '#/test-helpers/catalogue-api.js'
import { manageHandlers } from '#/test-helpers/manage.js'
import { csrf } from './csrf.js'

function crumbCookieHeader(response) {
  return [response.headers['set-cookie']]
    .flat()
    .find((cookie) => cookie?.startsWith('crumb='))
}

describe('#csrf', () => {
  let server

  beforeAll(async () => {
    server = await createServer()
    await server.initialize()
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  test('Should set the crumb cookie as HttpOnly and SameSite=Strict, because the token reaches forms from the server-rendered page, not from JavaScript', async () => {
    const response = await server.inject({ method: 'GET', url: '/cookies' })
    const cookie = crumbCookieHeader(response)

    expect(cookie).toBeDefined()
    expect(cookie).toMatch(/;\s*HttpOnly/i)
    expect(cookie).toMatch(/;\s*SameSite=Strict/i)
    expect(cookie).toMatch(/;\s*Path=\//i)
  })

  test('Should be configured explicitly, so a change of hapi’s defaults cannot weaken the cookie', () => {
    expect(csrf.options.cookieOptions).toMatchObject({
      isHttpOnly: true,
      isSameSite: 'Strict'
    })
  })

  test('Should leave the crumb cookie without the Secure flag outside production, where there is no HTTPS', async () => {
    const response = await server.inject({ method: 'GET', url: '/cookies' })

    expect(crumbCookieHeader(response)).not.toMatch(/;\s*Secure/i)
  })

  test('Should still put the same token in the sign-out form', async () => {
    const response = await server.inject({
      method: 'GET',
      url: '/auth/sign-out'
    })
    const cookieValue = /^crumb=([^;]+)/.exec(crumbCookieHeader(response))[1]

    expect(response.statusCode).toBe(statusCodes.ok)
    expect(response.payload).toContain(`name="crumb" value="${cookieValue}"`)
  })

  test('Should refuse a POST without the token', async () => {
    const response = await server.inject({
      method: 'POST',
      url: '/auth/sign-out',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      payload: ''
    })

    expect(response.statusCode).toBe(statusCodes.forbidden)
  })

  describe('For someone who may not use a restricted page (UI-PAGES.md section 2)', () => {
    function skips(route, capabilities) {
      return csrf.options.skip({
        route: { settings: route },
        app: { userCapabilities: capabilities }
      })
    }

    const restricted = (capability) => ({
      plugins: { [restrictedPlugin]: { capability } }
    })

    test.each([
      ['canManageDataAssets', {}, true],
      ['canManageDataAssets', { canManageDataAssets: false }, true],
      ['canManageDataAssets', { canManageDataAssets: 'yes' }, true],
      ['canManageDataAssets', { canManageDataAssets: true }, false],
      ['canAdministerCatalogue', { canManageDataAssets: true }, true],
      ['canAdministerCatalogue', { canAdministerCatalogue: true }, false],
      ['canCreateDataAssets', { canAdministerCatalogue: true }, true],
      ['canCreateDataAssets', { canCreateDataAssets: true }, false]
    ])(
      'Should skip the token check for a route that needs %s, for %j: %s',
      (capability, capabilities, expected) => {
        expect(skips(restricted(capability), capabilities)).toBe(expected)
      }
    )

    test('Should skip the check when the capabilities have not been read, because the page then says "Page not found"', () => {
      expect(skips(restricted('canManageDataAssets'), undefined)).toBe(true)
    })

    test.each([
      ['a route with no plugin options', {}],
      ['a route with other plugin options', { plugins: { other: true } }],
      ['a route marked with no capability', { plugins: { restricted: {} } }],
      [
        'a route whose capability is not text',
        { plugins: { restricted: { capability: true } } }
      ]
    ])(
      'Should never skip the check for %s, whatever the user may do',
      (_name, route) => {
        expect(skips(route, undefined)).toBe(false)
        expect(skips(route, {})).toBe(false)
        expect(skips(route, { canManageDataAssets: true })).toBe(false)
      }
    )
  })

  describe('A guarded route and an unguarded one, in a running server', () => {
    let probe

    beforeAll(async () => {
      probe = await createServer()
      probe.route({
        method: 'POST',
        path: '/manage/data-assets/test-guarded',
        options: managerOptions({ form: {} }),
        handler: () => 'saved'
      })
      // Under a restricted address, but not marked, so it asks for the token
      probe.route({
        method: 'POST',
        path: '/manage/data-assets/test-unguarded',
        handler: () => 'saved'
      })
      probe.route({
        method: 'POST',
        path: '/admin/test-unguarded',
        handler: () => 'saved'
      })
      await probe.initialize()
    })

    afterAll(async () => {
      await probe.stop({ timeout: 0 })
    })

    async function post(url, roles, options) {
      stubBackend(manageHandlers({}, { roles }))
      const browser = createBrowser(probe)
      await browser.get('/privacy')
      return browser.post(url, {}, options)
    }

    test('Should show "Page not found", not a refusal for the token, to a user who may not use a guarded route', async () => {
      const { response } = await post(
        '/manage/data-assets/test-guarded',
        ['CatalogueUser'],
        { crumb: null }
      )

      expect(response.statusCode).toBe(statusCodes.notFound)
    })

    test('Should ask a user who may use a guarded route for the token', async () => {
      const without = await post(
        '/manage/data-assets/test-guarded',
        ['DataSteward'],
        { crumb: null }
      )
      const withToken = await post('/manage/data-assets/test-guarded', [
        'DataSteward'
      ])

      expect(without.response.statusCode).toBe(statusCodes.forbidden)
      expect(withToken.response.statusCode).toBe(statusCodes.ok)
    })

    test.each(['/manage/data-assets/test-unguarded', '/admin/test-unguarded'])(
      'Should ask for the token on %s, which is not marked as restricted, from a user who may not use the area',
      async (url) => {
        const { response } = await post(url, ['CatalogueUser'], { crumb: null })

        expect(response.statusCode).toBe(statusCodes.forbidden)
      }
    )
  })
})
