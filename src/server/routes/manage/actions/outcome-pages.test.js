import { config } from '#/config/config.js'
import { statusCodes } from '#/server/common/constants/status-codes.js'
import { clearReferenceDataCache } from '#/server/common/helpers/catalogue-api/reference-data.js'
import { createServer } from '#/server/server.js'
import { captureLogs, normalise } from '#/test-helpers/admin.js'
import {
  base,
  deleteAddress,
  deletedAddress,
  deprecatedAddress,
  deprecateAddress,
  retireAddress,
  retiredAddress,
  searchResult,
  stubActionsApi
} from '#/test-helpers/actions.js'
import { expectNoAccessibilityViolations } from '#/test-helpers/axe.js'
import { createBrowser } from '#/test-helpers/browser.js'
import { backendRequests } from '#/test-helpers/catalogue-api.js'
import { apiError } from '#/test-helpers/catalogue-stubs.js'
import {
  completeDocument,
  dataAssetPath,
  identifier
} from '#/test-helpers/manage-data-asset.js'
import { shownForMilliseconds } from '../publish/publish-state.js'

/**
 * The pages that deprecating, retiring and deleting a data asset end on
 * (UI-PAGES.md section 5.19, UD23, journeys 2 and 3 criteria 14, 20 and 21,
 * interim decision 11): a panel, what happens next, links to go on, the
 * service's contact details and a link to give feedback, shown once, straight
 * after the action, from the server-side session.
 */

const title = 'Example Animal Movements'
const notFoundTitle = 'Page not found'
const problemTitle = 'Sorry, there is a problem with the service'
const yourDataAssets = '/manage/data-assets'

describe('The outcome pages (UI-PAGES.md section 5.19)', () => {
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

  const callsExceptMe = () =>
    backendRequests().filter(
      (request) => new URL(request.url).pathname !== '/v1/me'
    )

  const linksOf = ($) =>
    $('main ul.govuk-list a')
      .toArray()
      .map((link) => [normalise($(link).text()), $(link).attr('href')])

  async function deprecated({
    replacement = 'none',
    roles,
    after = 'DEPRECATED',
    isOpened
  } = {}) {
    const state = stubActionsApi({
      document: completeDocument({
        state: 'PUBLISHED',
        permissions: { canDeprecate: true }
      }),
      results: [searchResult('DA21111', 'Example Newer Movements')],
      roles
    })
    const browser = createBrowser(server)
    const address = `${deprecateAddress}?q=movements`
    await browser.get(address)
    const saved = await browser.post(deprecateAddress, {
      q: 'movements',
      revision: '3',
      replacement
    })
    state.document = completeDocument({ state: after })
    const outcome =
      isOpened === false
        ? {}
        : await browser.get(saved.response.headers.location)
    return { browser, state, saved, ...outcome }
  }

  async function retired({ roles, after = 'RETIRED', isOpened } = {}) {
    const state = stubActionsApi({
      document: completeDocument({
        state: 'PUBLISHED',
        permissions: { canRetire: true }
      }),
      roles
    })
    const browser = createBrowser(server)
    await browser.get(retireAddress)
    const saved = await browser.post(retireAddress, { revision: '3' })
    state.document = completeDocument({ state: after })
    const outcome =
      isOpened === false
        ? {}
        : await browser.get(saved.response.headers.location)
    return { browser, state, saved, ...outcome }
  }

  async function deleted({ roles, isOpened } = {}) {
    const state = stubActionsApi({
      document: completeDocument({
        state: 'DRAFT',
        permissions: { canDelete: true }
      }),
      roles
    })
    const browser = createBrowser(server)
    await browser.get(deleteAddress)
    const saved = await browser.post(deleteAddress, {
      revision: '3',
      confirm: 'yes'
    })
    const outcome =
      isOpened === false
        ? {}
        : await browser.get(saved.response.headers.location)
    return { browser, state, saved, ...outcome }
  }

  function expectContactAndFeedback($) {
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
  }

  describe('This data asset has been deprecated (criterion 20)', () => {
    test('Should confirm with a panel that has the title, as the confirmation page pattern says', async () => {
      const { response, $ } = await deprecated()

      expect(response.statusCode).toBe(statusCodes.ok)
      expect($('title').text()).toContain(
        'This data asset has been deprecated – Livestock Data Catalogue'
      )
      const panel = $('.govuk-panel--confirmation')
      expect(panel).toHaveLength(1)
      expect(normalise(panel.find('.govuk-panel__title').text())).toBe(
        'This data asset has been deprecated'
      )
      expect(normalise(panel.find('.govuk-panel__body').text())).toBe(title)
      expect($('h1')).toHaveLength(1)
      expect($('main form')).toHaveLength(0)
      expect($('.govuk-error-summary')).toHaveLength(0)
    })

    test('Should say what happens next, and name the replacement', async () => {
      const { $ } = await deprecated({ replacement: 'DA21111' })

      expect(normalise($('main h2').first().text())).toBe('What happens next')
      expect(normalise($('main').text())).toContain(
        'Catalogue users can still find it, with a label saying it is being replaced by Example Newer Movements. You can still change it, and they see your changes straight away. You cannot publish it again, but you can retire it.'
      )
    })

    test('Should say what happens next with no replacement when none replaces it', async () => {
      const { $ } = await deprecated({ replacement: 'none' })

      const text = normalise($('main').text())
      expect(text).toContain(
        'Catalogue users can still find it, with a label saying it is being replaced. You can still change it'
      )
      expect(text).not.toContain('being replaced by')
    })

    test('Should link back to the data asset, to it in the catalogue and to Your data assets', async () => {
      const { $ } = await deprecated()

      expect(linksOf($)).toEqual([
        [`Return to ${title}`, base],
        [`View ${title} in the catalogue`, `/data-assets/${identifier}`],
        ['Go to your data assets', yourDataAssets]
      ])
    })

    test("Should give the service's contact details and a link to give feedback, as every end page must", async () => {
      const { $ } = await deprecated()

      expectContactAndFeedback($)
    })

    test('Should have no accessibility problems', async () => {
      const { response } = await deprecated({ replacement: 'DA21111' })

      await expectNoAccessibilityViolations(response.payload)
    })

    test('Should escape the title and the replacement, whatever the API sends', async () => {
      const state = stubActionsApi({
        document: completeDocument({
          state: 'PUBLISHED',
          permissions: { canDeprecate: true }
        }),
        results: [searchResult('DA21111', '<img src=x onerror=alert(2)>')]
      })
      const browser = createBrowser(server)
      const address = `${deprecateAddress}?q=movements`
      await browser.get(address)
      const saved = await browser.post(deprecateAddress, {
        q: 'movements',
        revision: '3',
        replacement: 'DA21111'
      })
      state.document = completeDocument({ state: 'DEPRECATED' })
      state.document.data.attributes.titleName = '<img src=x onerror=alert(1)>'

      const { response, $ } = await browser.get(saved.response.headers.location)

      expect(response.payload).not.toContain('<img src=x')
      expect($('main').text()).toContain('<img src=x onerror=alert(1)>')
      expect($('main').text()).toContain('<img src=x onerror=alert(2)>')
    })
  })

  describe('This data asset has been retired (criteria 14 and 21)', () => {
    test('Should confirm with a panel that has the title', async () => {
      const { response, $ } = await retired()

      expect(response.statusCode).toBe(statusCodes.ok)
      expect($('title').text()).toContain(
        'This data asset has been retired – Livestock Data Catalogue'
      )
      const panel = $('.govuk-panel--confirmation')
      expect(normalise(panel.find('.govuk-panel__title').text())).toBe(
        'This data asset has been retired'
      )
      expect(normalise(panel.find('.govuk-panel__body').text())).toBe(title)
      expect($('h1')).toHaveLength(1)
    })

    test('Should say what happens next, and link back to the data asset and to Your data assets only', async () => {
      const { $ } = await retired()

      expect(normalise($('main h2').first().text())).toBe('What happens next')
      expect(normalise($('main').text())).toContain(
        'Catalogue users can no longer find or see it. It cannot be changed or published again.'
      )
      expect(linksOf($)).toEqual([
        [`Return to ${title}`, base],
        ['Go to your data assets', yourDataAssets]
      ])
    })

    test("Should give the service's contact details and a link to give feedback", async () => {
      const { $ } = await retired()

      expectContactAndFeedback($)
    })

    test('Should have no form, no error summary and no accessibility problems', async () => {
      const { response, $ } = await retired()

      expect($('main form')).toHaveLength(0)
      expect($('.govuk-error-summary')).toHaveLength(0)
      await expectNoAccessibilityViolations(response.payload)
    })
  })

  describe('Data asset [identifier] has been deleted (criterion 14)', () => {
    test('Should confirm with a panel that has the identifier, and say it will not be used again', async () => {
      const { response, $ } = await deleted()

      expect(response.statusCode).toBe(statusCodes.ok)
      expect($('title').text()).toContain(
        `Data asset ${identifier} has been deleted – Livestock Data Catalogue`
      )
      const panel = $('.govuk-panel--confirmation')
      expect(normalise(panel.find('.govuk-panel__title').text())).toBe(
        `Data asset ${identifier} has been deleted`
      )
      expect(panel.find('.govuk-panel__body')).toHaveLength(0)
      expect(normalise($('main h2').first().text())).toBe('What happens next')
      expect(normalise($('main').text())).toContain(
        'Its identifier will not be used again.'
      )
      expect($('h1')).toHaveLength(1)
    })

    test('Should link to Your data assets and, for a data steward, to create a data asset', async () => {
      const { $ } = await deleted()

      expect(linksOf($)).toEqual([
        ['Go to your data assets', yourDataAssets],
        ['Create a data asset', '/manage/data-assets/create']
      ])
    })

    test('Should not offer to create a data asset to an administrator who is not a data steward', async () => {
      const { $ } = await deleted({ roles: ['Administrator'] })

      expect(linksOf($)).toEqual([['Go to your data assets', yourDataAssets]])
    })

    test("Should give the service's contact details and a link to give feedback", async () => {
      const { $ } = await deleted()

      expectContactAndFeedback($)
    })

    test('Should read nothing from the API, because the data asset is gone and the identifier is in the session', async () => {
      const { state } = await deleted()
      const before = callsExceptMe().length

      const again = createBrowser(server)
      await again.get(deletedAddress)

      expect(callsExceptMe()).toHaveLength(before)
      expect(state.requests).toHaveLength(1)
    })

    test('Should have no accessibility problems', async () => {
      const { response } = await deleted()

      await expectNoAccessibilityViolations(response.payload)
    })
  })

  describe.each([
    ['deprecated', deprecated, deprecatedAddress, base],
    ['retired', retired, retiredAddress, base],
    ['deleted', deleted, deletedAddress, yourDataAssets]
  ])(
    'Shown once, from the server-side session (%s)',
    (_name, act, address, goesTo) => {
      test('Should send the user on when it is opened again, with a reload or the Back button', async () => {
        const { browser } = await act()

        const again = await browser.get(address)

        expect(again.response.statusCode).toBe(statusCodes.seeOther)
        expect(again.response.headers.location).toBe(goesTo)
        expect(again.$('.govuk-panel')).toHaveLength(0)
      })

      test('Should send the user on when the address is typed or copied, with nothing done', async () => {
        stubActionsApi({
          document: completeDocument({ state: 'DEPRECATED' })
        })

        const { response } = await createBrowser(server).get(address)

        expect(response.statusCode).toBe(statusCodes.seeOther)
        expect(response.headers.location).toBe(goesTo)
      })

      test('Should not show it to another browser, which has no such session', async () => {
        await act()

        const { response } = await createBrowser(server).get(address)

        expect(response.statusCode).toBe(statusCodes.seeOther)
      })

      test('Should send the user on when it is opened more than 2 minutes after the action', async () => {
        const { browser, saved } = await act({ isOpened: false })
        const spy = vi
          .spyOn(Date, 'now')
          .mockReturnValue(Date.now() + shownForMilliseconds + 1)

        try {
          const late = await browser.get(saved.response.headers.location)

          expect(late.response.statusCode).toBe(statusCodes.seeOther)
          expect(late.response.headers.location).toBe(goesTo)
          expect(late.$('.govuk-panel')).toHaveLength(0)
        } finally {
          spy.mockRestore()
        }
      })

      test('Should keep what the user did out of the address', async () => {
        const { saved } = await act({ isOpened: false })

        expect(saved.response.headers.location).toBe(address)
      })

      test('Should ignore anything in the address that says something was done', async () => {
        stubActionsApi({ document: completeDocument({ state: 'DEPRECATED' }) })

        const { response, $ } = await createBrowser(server).get(
          `${address}?done=yes&identifier=${identifier}`
        )

        expect(response.statusCode).toBe(statusCodes.seeOther)
        expect($('.govuk-panel')).toHaveLength(0)
      })
    }
  )

  describe('Who can see them', () => {
    test.each([
      ['deprecated', deprecated, deprecatedAddress],
      ['retired', retired, retiredAddress]
    ])(
      'Should show "Page not found" when the data asset is not %s, though the user has just acted, so it never confirms what is not true',
      async (_name, act, address) => {
        const { browser, saved } = await act({
          after: 'PUBLISHED',
          isOpened: false
        })

        const { response, $ } = await browser.get(
          saved.response.headers.location
        )

        expect(saved.response.headers.location).toBe(address)
        expect(response.statusCode).toBe(statusCodes.notFound)
        expect(normalise($('h1').text())).toBe(notFoundTitle)
      }
    )

    test.each([
      ['deprecated', deprecatedAddress],
      ['retired', retiredAddress],
      ['deleted', deletedAddress]
    ])(
      'Should show a catalogue user "Page not found" for %s, and read nothing',
      async (_name, address) => {
        stubActionsApi({ roles: ['CatalogueUser'] })

        const { response, $ } = await createBrowser(server).get(address)

        expect(response.statusCode).toBe(statusCodes.notFound)
        expect(normalise($('h1').text())).toBe(notFoundTitle)
        expect(callsExceptMe()).toHaveLength(0)
      }
    )

    test.each([
      ['deprecated', deprecatedAddress],
      ['retired', retiredAddress]
    ])(
      'Should show "Page not found" for a data asset the user does not manage, though it is %s',
      async (name, address) => {
        stubActionsApi({
          document: completeDocument({
            state: name === 'deprecated' ? 'DEPRECATED' : 'RETIRED',
            permissions: { canManage: false }
          })
        })

        const { response } = await createBrowser(server).get(address)

        expect(response.statusCode).toBe(statusCodes.notFound)
        expect(logs.text()).toContain('manage-page-refused')
      }
    )

    test.each([
      ['NOT_FOUND', statusCodes.notFound],
      ['FORBIDDEN', statusCodes.forbidden]
    ])(
      'Should show "Page not found" when the API says %s',
      async (code, status) => {
        stubActionsApi({
          overrides: { [`GET ${dataAssetPath}`]: () => apiError(status, code) }
        })

        const { response } = await createBrowser(server).get(deprecatedAddress)

        expect(response.statusCode).toBe(statusCodes.notFound)
      }
    )

    test.each(['da11111', 'DA1111', 'DA1111I'])(
      'Should show "Page not found" for the identifier %s, with no call to the API',
      async (bad) => {
        stubActionsApi()

        const { response } = await createBrowser(server).get(
          `/manage/data-assets/${bad}/deprecated`
        )

        expect(response.statusCode).toBe(statusCodes.notFound)
        expect(callsExceptMe()).toHaveLength(0)
      }
    )

    test.each([
      ['deprecated', deprecatedAddress],
      ['retired', retiredAddress],
      ['deleted', deletedAddress]
    ])(
      'Should send someone who is not signed in to sign in, for %s',
      async (_name, address) => {
        stubActionsApi()

        const { response } = await createBrowser(server, null).get(address)

        expect([statusCodes.found, statusCodes.seeOther]).toContain(
          response.statusCode
        )
        expect(response.headers.location).toContain('/auth/sign-in')
        expect(callsExceptMe()).toHaveLength(0)
      }
    )

    test('Should show the problem page when the data asset cannot be read', async () => {
      stubActionsApi({
        overrides: {
          [`GET ${dataAssetPath}`]: () => apiError(500, 'UNEXPECTED')
        }
      })

      const { response, $ } = await createBrowser(server).get(retiredAddress)

      expect(response.statusCode).toBe(statusCodes.serviceUnavailable)
      expect(normalise($('h1').text())).toBe(problemTitle)
    })
  })
})
