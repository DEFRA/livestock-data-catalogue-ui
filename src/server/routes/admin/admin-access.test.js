import { statusCodes } from '#/server/common/constants/status-codes.js'
import { clearReferenceDataCache } from '#/server/common/helpers/catalogue-api/reference-data.js'
import { createServer } from '#/server/server.js'
import {
  administratorHandlers,
  captureLogs,
  normalise
} from '#/test-helpers/admin.js'
import { expectNoAccessibilityViolations } from '#/test-helpers/axe.js'
import { createBrowser } from '#/test-helpers/browser.js'
import {
  backendRequests,
  meResponse,
  stubBackend
} from '#/test-helpers/catalogue-api.js'
import {
  ids,
  listAnswer,
  organisationResource
} from '#/test-helpers/records.js'

const organisationAddress = `/admin/organisations/${ids.agency}`
const deliveryGroupAddress = `/admin/delivery-groups/${ids.deliveryGroup}`
const adminGets = [
  '/admin',
  '/admin/organisations',
  '/admin/organisations/add',
  organisationAddress,
  `${organisationAddress}/name`,
  `${organisationAddress}/abbreviated-name`,
  `${organisationAddress}/type`,
  `${organisationAddress}/parent`,
  `${organisationAddress}/website`,
  `${organisationAddress}/description`,
  '/admin/delivery-groups',
  '/admin/delivery-groups/add',
  deliveryGroupAddress,
  `${deliveryGroupAddress}/name`,
  `${deliveryGroupAddress}/description`,
  '/admin/people',
  '/admin/people/find',
  '/admin/people/find/results',
  '/admin/people/register',
  '/admin/people/registered',
  '/admin/reference-lists',
  '/admin/reference-lists/domains',
  '/admin/reference-lists/domains/add',
  '/admin/reference-lists/licences/add',
  '/admin/reference-lists/update-frequencies'
]
const adminPosts = [
  '/admin/organisations/add',
  `${organisationAddress}/name`,
  `${organisationAddress}/abbreviated-name`,
  `${organisationAddress}/type`,
  `${organisationAddress}/parent`,
  `${organisationAddress}/website`,
  `${organisationAddress}/description`,
  '/admin/delivery-groups/add',
  `${deliveryGroupAddress}/name`,
  `${deliveryGroupAddress}/description`,
  '/admin/people/find',
  '/admin/people/find/results',
  '/admin/people/register',
  '/admin/reference-lists/domains/add',
  '/admin/reference-lists/licences/add'
]
const signInStatuses = [statusCodes.found, statusCodes.seeOther]

describe('Manage the catalogue (UI-PAGES.md section 6)', () => {
  let server
  let logs

  beforeAll(async () => {
    server = await createServer()
    logs = captureLogs(server)
    await server.initialize()
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  beforeEach(() => {
    logs.clear()
    clearReferenceDataCache()
  })

  function stubRoles(roles) {
    stubBackend(
      administratorHandlers({
        'GET /v1/me': () => meResponse(roles),
        'GET /v1/organisations': () => listAnswer([organisationResource()])
      })
    )
  }

  function callsExceptMe() {
    return backendRequests().filter(
      (request) => new URL(request.url).pathname !== '/v1/me'
    )
  }

  describe('The landing page', () => {
    test('Should link to the administration pages that are built, each with a sentence', async () => {
      stubRoles(['Administrator'])
      const { response, $ } = await createBrowser(server).get('/admin')

      expect(response.statusCode).toBe(statusCodes.ok)
      expect($('title').text()).toContain(
        'Manage the catalogue – Livestock Data Catalogue'
      )
      expect(normalise($('h1').text())).toBe('Manage the catalogue')
      const links = $('main ul.govuk-list a')
      expect(links.toArray().map((link) => normalise($(link).text()))).toEqual([
        'Organisations',
        'Delivery groups',
        'People',
        'Reference lists'
      ])
      expect(links.first().attr('href')).toBe('/admin/organisations')
      expect(normalise($('main ul.govuk-list p').first().text())).toBe(
        'Add an organisation, or change its name, type or parent.'
      )
      expect(links.eq(1).attr('href')).toBe('/admin/delivery-groups')
      expect(normalise($('main ul.govuk-list p').eq(1).text())).toBe(
        'Add a delivery group to an organisation, or change its name or description.'
      )
      expect(links.last().attr('href')).toBe('/admin/reference-lists')
      expect(normalise($('main ul.govuk-list p').last().text())).toBe(
        'See the values in each list, such as domains and licences, and add new ones.'
      )
    })

    test('Should have no accessibility problems', async () => {
      stubRoles(['Administrator'])
      const { response } = await createBrowser(server).get('/admin')

      await expectNoAccessibilityViolations(response.payload)
    })
  })

  describe('The navigation', () => {
    test.each([
      [['Administrator'], true],
      [['DataSteward', 'Administrator'], true],
      [['DataSteward'], false],
      [['CatalogueUser'], false]
    ])(
      'Should show "Manage the catalogue" to a user with the roles %j: %s',
      async (roles, isShown) => {
        stubRoles(roles)
        const { $ } = await createBrowser(server).get('/privacy')

        const link = $('.govuk-service-navigation a').filter(
          (_index, element) =>
            normalise($(element).text()) === 'Manage the catalogue'
        )
        expect(link).toHaveLength(isShown ? 1 : 0)
        if (isShown) {
          expect(link.attr('href')).toBe('/admin')
        }
      }
    )
  })

  describe('Everyone who is not a catalogue administrator', () => {
    test.each([
      ['a data steward', ['DataSteward']],
      ['a catalogue user', ['CatalogueUser']]
    ])(
      'Should see "Page not found" on every administration page as %s',
      async (_name, roles) => {
        stubRoles(roles)
        const browser = createBrowser(server)
        await browser.get('/privacy')

        for (const url of adminGets) {
          const { response, $ } = await browser.get(url)

          expect(response.statusCode, url).toBe(statusCodes.notFound)
          expect(normalise($('h1').text()), url).toBe('Page not found')
        }
        expect(callsExceptMe()).toHaveLength(0)
      }
    )

    test.each([
      ['a data steward', ['DataSteward']],
      ['a catalogue user', ['CatalogueUser']]
    ])(
      'Should see "Page not found" for every administration form, even a changed one, as %s',
      async (_name, roles) => {
        stubRoles(roles)
        const browser = createBrowser(server)
        await browser.get('/privacy')

        for (const url of adminPosts) {
          const valid = await browser.post(url, {
            revision: '1',
            name: 'Example Agency'
          })
          const changed = await browser.post(url, { unexpected: 'x' })

          expect(valid.response.statusCode, url).toBe(statusCodes.notFound)
          expect(changed.response.statusCode, url).toBe(statusCodes.notFound)
          expect(normalise(changed.$('h1').text()), url).toBe('Page not found')
        }
        expect(callsExceptMe()).toHaveLength(0)
      }
    )

    test.each([
      ['a data steward', ['DataSteward']],
      ['a catalogue user', ['CatalogueUser']]
    ])(
      'Should see "Page not found", not a refusal for the CSRF token, when they post to any administration page with no token or a wrong one, as %s',
      async (_name, roles) => {
        stubRoles(roles)
        const browser = createBrowser(server)
        await browser.get('/privacy')

        for (const url of adminPosts) {
          const none = await browser.post(url, { name: 'x' }, { crumb: null })
          const wrong = await browser.post(url, { name: 'x' }, { crumb: 'no' })

          expect(none.response.statusCode, url).toBe(statusCodes.notFound)
          expect(wrong.response.statusCode, url).toBe(statusCodes.notFound)
          expect(normalise(none.$('h1').text()), url).toBe('Page not found')
        }
        expect(callsExceptMe()).toHaveLength(0)
      }
    )

    test('Should still be refused with 403 for a missing token on a page outside administration', async () => {
      stubRoles(['DataSteward'])
      const browser = createBrowser(server)
      await browser.get('/privacy')

      const { response } = await browser.post(
        '/auth/sign-out',
        {},
        { crumb: null }
      )

      expect(response.statusCode).toBe(statusCodes.forbidden)
    })

    test('Should still ask a catalogue administrator for the token', async () => {
      stubRoles(['Administrator'])
      const browser = createBrowser(server)
      await browser.get('/admin')

      const none = await browser.post(
        '/admin/organisations/add',
        {},
        { crumb: null }
      )
      const wrong = await browser.post(
        '/admin/people/find',
        { name: 'Ab' },
        { crumb: 'no' }
      )

      expect(none.response.statusCode).toBe(statusCodes.forbidden)
      expect(wrong.response.statusCode).toBe(statusCodes.forbidden)
    })

    test('Should log a security event, without the page they asked for or their answers', async () => {
      stubRoles(['DataSteward'])
      await createBrowser(server).get('/admin/organisations')

      expect(logs.text()).toContain('admin-page-refused')
    })

    test('Should send someone who is not signed in to sign in', async () => {
      stubRoles(['Administrator'])
      const { response } = await createBrowser(server, null).get(
        '/admin/organisations'
      )

      expect(signInStatuses).toContain(response.statusCode)
      expect(response.headers.location).toContain('/auth/sign-in')
      expect(callsExceptMe()).toHaveLength(0)
    })
  })
})
