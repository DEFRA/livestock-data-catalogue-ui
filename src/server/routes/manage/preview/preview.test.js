import { statusCodes } from '#/server/common/constants/status-codes.js'
import { clearReferenceDataCache } from '#/server/common/helpers/catalogue-api/reference-data.js'
import { createServer } from '#/server/server.js'
import { captureLogs, normalise } from '#/test-helpers/admin.js'
import { expectNoAccessibilityViolations } from '#/test-helpers/axe.js'
import { createBrowser } from '#/test-helpers/browser.js'
import { backendRequests, stubBackend } from '#/test-helpers/catalogue-api.js'
import { apiError, queryOf } from '#/test-helpers/catalogue-stubs.js'
import {
  completeDocument,
  dataAssetAnswer,
  dataAssetPath,
  draftDocument,
  identifier
} from '#/test-helpers/manage-data-asset.js'
import { manageHandlers } from '#/test-helpers/manage.js'

const previewAddress = `/manage/data-assets/${identifier}/preview`
const overviewAddress = `/manage/data-assets/${identifier}`
const serviceName = 'Livestock Data Catalogue'

describe('The preview of the catalogue page (UI-PAGES.md section 5.12, REG-AC-082, MNT-AC-063)', () => {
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

  function stubApi({
    document = completeDocument({ state: 'DRAFT' }),
    overrides = {},
    ...user
  } = {}) {
    stubBackend(
      manageHandlers(
        {
          [`GET ${dataAssetPath}`]: () => dataAssetAnswer(document),
          ...overrides
        },
        user
      )
    )
  }

  function load(url = previewAddress, auth) {
    return auth === undefined
      ? createBrowser(server).get(url)
      : createBrowser(server, auth).get(url)
  }

  function callsExceptMe() {
    return backendRequests().filter(
      (request) => new URL(request.url).pathname !== '/v1/me'
    )
  }

  describe('The page', () => {
    test.each(['DRAFT', 'PUBLISHED', 'DEPRECATED', 'RETIRED'])(
      'Should show a %s data asset to its manager, as the catalogue page would show it',
      async (state) => {
        stubApi({ document: completeDocument({ state }) })

        const { response, $ } = await load()

        expect(response.statusCode).toBe(statusCodes.ok)
        expect($('title').text()).toContain(
          `Preview: Example Animal Movements – ${serviceName}`
        )
        expect(normalise($('h1').text())).toBe('Example Animal Movements')
        expect(normalise($('.govuk-caption-xl').text())).toBe('Data asset')
        expect(
          $('main h2')
            .toArray()
            .map((heading) => normalise($(heading).text()))
        ).toEqual(
          expect.arrayContaining([
            'Contents',
            'About this data asset',
            'Coverage and dates',
            'Responsibility',
            'Access and use',
            'Ways to get this data'
          ])
        )
      }
    )

    test('Should say it is a preview, and link back to the overview', async () => {
      stubApi()

      const { $ } = await load()

      const banner = $('.govuk-notification-banner')
      expect(banner).toHaveLength(1)
      expect(banner.attr('role')).toBe('region')
      expect(
        normalise(banner.find('.govuk-notification-banner__heading').text())
      ).toBe(
        'This is a preview. Catalogue users cannot see draft or retired data assets.'
      )
      const link = banner.find('a')
      expect(normalise(link.text())).toBe('Return to Example Animal Movements')
      expect(link.attr('href')).toBe(overviewAddress)
    })

    test('Should put the banner before the heading', async () => {
      stubApi()

      const { $ } = await load()

      expect(
        $('.govuk-notification-banner').nextAll('.govuk-caption-xl')
      ).toHaveLength(1)
      expect($('.govuk-notification-banner').nextAll('h1')).toHaveLength(1)
    })

    test('Should show the details as the catalogue page does, with names and not codes', async () => {
      stubApi()

      const { $ } = await load()

      const text = normalise($('main').text())
      expect(text).toContain('Master Data')
      expect(text).toContain('Example Movements API')
      expect(text).toContain('Example Agency')
      expect(text).not.toContain('MASTER_DATA')
    })

    test('Should show only related data assets that are published or deprecated, as the catalogue page does, even though the API gives a manager more', async () => {
      stubApi({ document: completeDocument({ state: 'DRAFT' }) })

      const { $ } = await load()

      const related = normalise($('.app-related-items').text())
      expect(related).toContain('Example Source Data')
      expect(related).not.toContain('Example Hidden Draft')
      expect(related).not.toContain('DA11115')
    })

    test('Should not link to Manage this data asset, because the banner links back', async () => {
      stubApi()

      const { $ } = await load()

      expect($('main a[href^="/manage/"]')).toHaveLength(1)
      expect(
        $('main a[href="/manage/data-assets/DA11115"]').closest(
          '.govuk-notification-banner'
        )
      ).toHaveLength(1)
    })

    test('Should never ask for the approver, who the catalogue page never shows', async () => {
      stubApi()

      await load()

      const read = backendRequests().find(
        (request) => new URL(request.url).pathname === dataAssetPath
      )
      expect(queryOf(read).get('include')).not.toContain('approvedBy')
    })

    test('Should show a draft that the catalogue page itself does not show, even to its manager', async () => {
      stubApi({ document: completeDocument({ state: 'DRAFT' }) })
      const browser = createBrowser(server)

      const preview = await browser.get(previewAddress)
      const catalogue = await browser.get(`/data-assets/${identifier}`)

      expect(preview.response.statusCode).toBe(statusCodes.ok)
      expect(catalogue.response.statusCode).toBe(statusCodes.notFound)
    })

    test('Should show a new draft that has almost nothing in it', async () => {
      stubApi({ document: draftDocument() })

      const { response, $ } = await load()

      expect(response.statusCode).toBe(statusCodes.ok)
      expect(normalise($('h1').text())).toBe('Example Draft Movements')
    })

    test('Should show text from the API as text, never as markup', async () => {
      const document = completeDocument()
      document.data.attributes.titleName = '<script>alert(1)</script>'
      stubApi({ document })

      const { $ } = await load()

      expect($('main script')).toHaveLength(0)
      expect(normalise($('h1').text())).toBe('<script>alert(1)</script>')
    })
  })

  describe('Who can see it', () => {
    test('Should show "Page not found" to a catalogue user, and read nothing', async () => {
      stubApi({ roles: ['CatalogueUser'] })

      const { response } = await load()

      expect(response.statusCode).toBe(statusCodes.notFound)
      expect(callsExceptMe()).toHaveLength(0)
    })

    test('Should show "Page not found" for a data asset the user does not manage, though it is published and the API gives it to them', async () => {
      stubApi({
        document: completeDocument({
          state: 'PUBLISHED',
          permissions: { canManage: false }
        })
      })

      const { response, $ } = await load()

      expect(response.statusCode).toBe(statusCodes.notFound)
      expect($('main').text()).not.toContain('Example Animal Movements')
      expect(logs.text()).toContain('manage-page-refused')
    })

    test.each([
      ['NOT_FOUND', statusCodes.notFound],
      ['FORBIDDEN', statusCodes.forbidden]
    ])(
      'Should show "Page not found" when the API says %s',
      async (code, status) => {
        stubApi({
          overrides: { [`GET ${dataAssetPath}`]: () => apiError(status, code) }
        })

        const { response } = await load()

        expect(response.statusCode).toBe(statusCodes.notFound)
      }
    )

    test('Should show "Page not found" for an identifier that is not one, with no call to the API', async () => {
      stubApi()

      const { response } = await load('/manage/data-assets/da11111/preview')

      expect(response.statusCode).toBe(statusCodes.notFound)
      expect(callsExceptMe()).toHaveLength(0)
    })

    test('Should send someone who is not signed in to sign in', async () => {
      stubApi()

      const { response } = await load(previewAddress, null)

      expect([statusCodes.found, statusCodes.seeOther]).toContain(
        response.statusCode
      )
      expect(response.headers.location).toContain('/auth/sign-in')
    })

    test('Should show the problem page when the API fails', async () => {
      stubApi({
        overrides: {
          [`GET ${dataAssetPath}`]: () =>
            apiError(statusCodes.internalServerError, 'UNEXPECTED')
        }
      })

      const { response } = await load()

      expect(response.statusCode).toBe(statusCodes.serviceUnavailable)
    })

    test('Should show the problem page when a list of names cannot be read, after the data asset was', async () => {
      stubApi({
        overrides: {
          'GET /v1/licences': () =>
            apiError(statusCodes.internalServerError, 'UNEXPECTED')
        }
      })

      const { response } = await load()

      expect(response.statusCode).toBe(statusCodes.serviceUnavailable)
    })
  })

  describe('The catalogue page is unchanged by the preview', () => {
    test('Should still not show a banner, or a preview title, on the catalogue page', async () => {
      stubApi({ document: completeDocument({ state: 'PUBLISHED' }) })

      const { $ } = await load(`/data-assets/${identifier}`)

      expect($('.govuk-notification-banner')).toHaveLength(0)
      expect($('title').text()).not.toContain('Preview')
      expect($('main a[href="/manage/data-assets/DA11115"]')).toHaveLength(1)
    })
  })

  describe('Accessibility (axe, every page state)', () => {
    test.each(['DRAFT', 'PUBLISHED', 'DEPRECATED', 'RETIRED'])(
      'Should have no problems axe can find for a %s data asset',
      async (state) => {
        stubApi({ document: completeDocument({ state }) })

        const { response } = await load()

        await expectNoAccessibilityViolations(response.payload)
      }
    )

    test('Should have no problems axe can find for a new draft', async () => {
      stubApi({ document: draftDocument() })

      const { response } = await load()

      await expectNoAccessibilityViolations(response.payload)
    })
  })
})
