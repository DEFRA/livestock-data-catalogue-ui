import { config } from '#/config/config.js'
import { statusCodes } from '#/server/common/constants/status-codes.js'
import { clearReferenceDataCache } from '#/server/common/helpers/catalogue-api/reference-data.js'
import { createServer } from '#/server/server.js'
import { captureLogs, normalise } from '#/test-helpers/admin.js'
import { expectNoAccessibilityViolations } from '#/test-helpers/axe.js'
import { createBrowser } from '#/test-helpers/browser.js'
import { backendRequests } from '#/test-helpers/catalogue-api.js'
import { apiError } from '#/test-helpers/catalogue-stubs.js'
import {
  completeDocument,
  dataAssetPath,
  identifier
} from '#/test-helpers/manage-data-asset.js'
import { stubPublishApi } from '#/test-helpers/publishing.js'
import { shownForMilliseconds } from './publish-state.js'

const base = `/manage/data-assets/${identifier}`
const publishAddress = `${base}/publish`
const publishedAddress = `${base}/published`
const title = 'Example Animal Movements'
const notFoundTitle = 'Page not found'
const problemTitle = 'Sorry, there is a problem with the service'

describe('Data asset published (UI-PAGES.md section 5.11, UD23, interim decision 11, journeys 2 and 3 criterion 12)', () => {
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

  /** Publishes, as the browser would, and follows the redirect. */
  async function published({ browser = createBrowser(server) } = {}) {
    await browser.get(publishAddress)
    const saved = await browser.post(publishAddress, { revision: '3' })
    const confirmation = await browser.get(saved.response.headers.location)
    return { browser, saved, ...confirmation }
  }

  function callsExceptMe() {
    return backendRequests().filter(
      (request) => new URL(request.url).pathname !== '/v1/me'
    )
  }

  describe('Straight after publishing', () => {
    test('Should confirm with a panel that has the identifier, as the confirmation page pattern says', async () => {
      stubPublishApi()

      const { response, $ } = await published()

      expect(response.statusCode).toBe(statusCodes.ok)
      expect($('title').text()).toContain(
        'Data asset published – Livestock Data Catalogue'
      )
      const panel = $('.govuk-panel--confirmation')
      expect(panel).toHaveLength(1)
      expect(normalise(panel.find('.govuk-panel__title').text())).toBe(
        'Data asset published'
      )
      expect(normalise(panel.find('.govuk-panel__body').text())).toBe(
        `Its identifier is ${identifier}`
      )
      expect(panel.find('.govuk-panel__body strong').text()).toBe(identifier)
      expect($('h1')).toHaveLength(1)
    })

    test('Should say what happens next', async () => {
      stubPublishApi()

      const { $ } = await published()

      expect(normalise($('main h2').first().text())).toBe('What happens next')
      const text = normalise($('main').text())
      expect(text).toContain(
        `Catalogue users can now find ${title} by searching and browsing. It stays published until you deprecate or retire it.`
      )
      expect(text).toContain(
        'Some changes send it back to draft, and catalogue users cannot see it until you publish it again. Each question tells you if it will.'
      )
    })

    test('Should link to the data asset in the catalogue and to Your data assets, and to create another for a data steward', async () => {
      stubPublishApi()

      const { $ } = await published()

      const links = $('main ul.govuk-list a')
        .toArray()
        .map((link) => [normalise($(link).text()), $(link).attr('href')])
      expect(links).toEqual([
        [`View ${title} in the catalogue`, `/data-assets/${identifier}`],
        ['Go to your data assets', '/manage/data-assets'],
        ['Create another data asset', '/manage/data-assets/create']
      ])
    })

    test('Should not offer to create another data asset to an administrator who is not a data steward', async () => {
      stubPublishApi({ roles: ['Administrator'] })

      const { $ } = await published()

      const links = $('main ul.govuk-list a')
        .toArray()
        .map((link) => normalise($(link).text()))
      expect(links).toEqual([
        `View ${title} in the catalogue`,
        'Go to your data assets'
      ])
    })

    test("Should give the service's contact details and a link to give feedback, as every end page must", async () => {
      stubPublishApi()

      const { $ } = await published()

      const feedbackEmail = config.get('feedbackEmail')
      const contact = $('main p:contains("If you need help")')
      expect(normalise(contact.text())).toBe(
        `If you need help, contact the catalogue team at ${feedbackEmail}.`
      )
      expect(contact.find('a').attr('href')).toMatch(
        new RegExp(`^mailto:${feedbackEmail.replace('.', '\\.')}\\?subject=`)
      )
      const feedback = $('main a').last()
      expect(normalise(feedback.text())).toBe(
        'What did you think of this service?'
      )
      expect(feedback.attr('href')).toBe('/report-a-problem')
    })

    test('Should have no form, and no error summary', async () => {
      stubPublishApi()

      const { $ } = await published()

      expect($('main form')).toHaveLength(0)
      expect($('.govuk-error-summary')).toHaveLength(0)
    })

    test('Should have no accessibility problems', async () => {
      stubPublishApi()

      const { response } = await published()

      await expectNoAccessibilityViolations(response.payload)
    })

    test('Should escape the title and the identifier, whatever the API sends', async () => {
      const state = stubPublishApi()
      const browser = createBrowser(server)
      await browser.get(publishAddress)
      await browser.post(publishAddress, { revision: '3' })
      state.document.data.attributes.titleName = '<img src=x onerror=alert(1)>'

      const { response, $ } = await browser.get(publishedAddress)

      expect(response.payload).not.toContain('<img src=x')
      expect($('main').text()).toContain('<img src=x onerror=alert(1)>')
    })
  })

  describe('Shown once, from the server-side session (interim decision 11)', () => {
    test('Should send the user to the overview when it is opened more than 2 minutes after publishing', async () => {
      stubPublishApi()
      const browser = createBrowser(server)
      await browser.get(publishAddress)
      const saved = await browser.post(publishAddress, { revision: '3' })
      const spy = vi
        .spyOn(Date, 'now')
        .mockReturnValue(Date.now() + shownForMilliseconds + 1)

      try {
        const late = await browser.get(saved.response.headers.location)

        expect(late.response.statusCode).toBe(statusCodes.seeOther)
        expect(late.response.headers.location).toBe(base)
        expect(late.$('.govuk-panel')).toHaveLength(0)
      } finally {
        spy.mockRestore()
      }
    })

    test('Should send the user to the overview when it is opened again, with a reload or the Back button', async () => {
      stubPublishApi()
      const { browser } = await published()

      const again = await browser.get(publishedAddress)

      expect(again.response.statusCode).toBe(statusCodes.seeOther)
      expect(again.response.headers.location).toBe(base)
    })

    test('Should send the user to the overview when the address is typed or copied, with nothing published', async () => {
      stubPublishApi()

      const { response } = await createBrowser(server).get(publishedAddress)

      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(response.headers.location).toBe(base)
    })

    test('Should ignore anything in the address that says something was published', async () => {
      stubPublishApi()

      const { response, $ } = await createBrowser(server).get(
        `${publishedAddress}?published=yes&identifier=${identifier}`
      )

      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect($('.govuk-panel')).toHaveLength(0)
    })

    test('Should not show it to another browser, which has no such session', async () => {
      stubPublishApi()
      await published()

      const { response } = await createBrowser(server).get(publishedAddress)

      expect(response.statusCode).toBe(statusCodes.seeOther)
    })

    test('Should keep what the user published out of the address', async () => {
      stubPublishApi()

      const { saved } = await published()

      expect(saved.response.headers.location).toBe(publishedAddress)
    })
  })

  describe('Who can see it', () => {
    test('Should show "Page not found" when the data asset is not published, though the user has just published it', async () => {
      const state = stubPublishApi()
      const browser = createBrowser(server)
      await browser.get(publishAddress)
      await browser.post(publishAddress, { revision: '3' })
      state.document = completeDocument({ state: 'DEPRECATED' })

      const { response, $ } = await browser.get(publishedAddress)

      expect(response.statusCode).toBe(statusCodes.notFound)
      expect(normalise($('h1').text())).toBe(notFoundTitle)
    })

    test('Should show a catalogue user "Page not found", and read nothing', async () => {
      stubPublishApi({ roles: ['CatalogueUser'] })

      const { response, $ } = await createBrowser(server).get(publishedAddress)

      expect(response.statusCode).toBe(statusCodes.notFound)
      expect(normalise($('h1').text())).toBe(notFoundTitle)
      expect(callsExceptMe()).toHaveLength(0)
    })

    test('Should show "Page not found" for a data asset the user does not manage, though it is published', async () => {
      stubPublishApi({
        document: completeDocument({
          state: 'PUBLISHED',
          permissions: { canManage: false }
        })
      })

      const { response, $ } = await createBrowser(server).get(publishedAddress)

      expect(response.statusCode).toBe(statusCodes.notFound)
      expect(normalise($('h1').text())).toBe(notFoundTitle)
      expect(logs.text()).toContain('manage-page-refused')
    })

    test.each([
      ['NOT_FOUND', statusCodes.notFound],
      ['FORBIDDEN', statusCodes.forbidden]
    ])(
      'Should show "Page not found" when the API says %s',
      async (code, status) => {
        stubPublishApi({
          overrides: {
            [`GET ${dataAssetPath}`]: () => apiError(status, code)
          }
        })

        const { response } = await createBrowser(server).get(publishedAddress)

        expect(response.statusCode).toBe(statusCodes.notFound)
      }
    )

    test.each(['da11111', 'DA1111', 'DA1111I', '%2e%2e'])(
      'Should show "Page not found" for the identifier %s, with no call to the API',
      async (bad) => {
        stubPublishApi()

        const { response } = await createBrowser(server).get(
          `/manage/data-assets/${bad}/published`
        )

        expect(response.statusCode).toBe(statusCodes.notFound)
        expect(callsExceptMe()).toHaveLength(0)
      }
    )

    test('Should send someone who is not signed in to sign in', async () => {
      stubPublishApi()

      const { response } = await createBrowser(server, null).get(
        publishedAddress
      )

      expect([statusCodes.found, statusCodes.seeOther]).toContain(
        response.statusCode
      )
      expect(response.headers.location).toContain('/auth/sign-in')
      expect(callsExceptMe()).toHaveLength(0)
    })

    test('Should show the problem page when the data asset cannot be read', async () => {
      stubPublishApi({
        overrides: {
          [`GET ${dataAssetPath}`]: () => apiError(500, 'UNEXPECTED')
        }
      })

      const { response, $ } = await createBrowser(server).get(publishedAddress)

      expect(response.statusCode).toBe(statusCodes.serviceUnavailable)
      expect(normalise($('h1').text())).toBe(problemTitle)
    })
  })
})
