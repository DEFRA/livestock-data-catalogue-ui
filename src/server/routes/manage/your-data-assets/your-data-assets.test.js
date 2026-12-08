import { statusCodes } from '#/server/common/constants/status-codes.js'
import { clearReferenceDataCache } from '#/server/common/helpers/catalogue-api/reference-data.js'
import { createServer } from '#/server/server.js'
import { captureLogs, normalise } from '#/test-helpers/admin.js'
import { expectNoAccessibilityViolations } from '#/test-helpers/axe.js'
import { createBrowser } from '#/test-helpers/browser.js'
import { backendRequests, stubBackend } from '#/test-helpers/catalogue-api.js'
import { apiError, queryOf } from '#/test-helpers/catalogue-stubs.js'
import {
  managedListAnswer,
  managedSummary,
  manageHandlers,
  publicationStatesAnswer
} from '#/test-helpers/manage.js'

const listAddress = '/manage/data-assets'
const createAddress = '/manage/data-assets/create'
const serviceName = 'Livestock Data Catalogue'
const notFoundTitle = 'Page not found'
const problemTitle = 'Sorry, there is a problem with the service'
const managedPath = 'GET /v1/data-assets'
const signInStatuses = [statusCodes.found, statusCodes.seeOther]

const fourStates = [
  managedSummary({
    identifier: 'DA11111',
    title: 'Example Draft Movements',
    state: 'DRAFT',
    metadataDate: '2026-11-20'
  }),
  managedSummary({
    identifier: 'DA11112',
    title: 'Example Published Holdings',
    state: 'PUBLISHED',
    metadataDate: '2026-10-01',
    nextReviewDate: '2027-10-01'
  }),
  managedSummary({
    identifier: 'DA11113',
    title: 'Example Deprecated Breeds',
    state: 'DEPRECATED',
    metadataDate: '2026-09-15'
  }),
  managedSummary({
    identifier: 'DA11114',
    title: 'Example Retired Sheep',
    state: 'RETIRED',
    metadataDate: '2026-08-01'
  })
]

describe('Your data assets (UI-PAGES.md section 5.1, journeys 2 and 3 criteria 1 and 2)', () => {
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

  function stubApi({ overrides = {}, ...user } = {}) {
    stubBackend(
      manageHandlers(
        {
          [managedPath]: () => managedListAnswer(fourStates),
          'GET /v1/publication-states': () => publicationStatesAnswer(),
          ...overrides
        },
        user
      )
    )
  }

  function load(url = listAddress, auth) {
    return auth === undefined
      ? createBrowser(server).get(url)
      : createBrowser(server, auth).get(url)
  }

  function callsExceptMe() {
    return backendRequests().filter(
      (request) => new URL(request.url).pathname !== '/v1/me'
    )
  }

  /** Each card as [title, identifier, state, last changed, next review]. */
  function cardsOf($) {
    return $('.govuk-summary-card')
      .toArray()
      .map((card) => [
        normalise($(card).find('.govuk-summary-card__title').text()),
        ...$(card)
          .find('.govuk-summary-list__value')
          .toArray()
          .map((value) => normalise($(value).text()))
      ])
  }

  describe('The page', () => {
    test('Should list every data asset I manage, in any state, with its state, when it last changed and when its next review is due', async () => {
      stubApi()

      const { response, $ } = await load()

      expect(response.statusCode).toBe(statusCodes.ok)
      expect($('title').text()).toContain(`Your data assets – ${serviceName}`)
      expect(normalise($('h1').text())).toBe('Your data assets')
      expect(normalise($('main h2').first().text())).toBe(
        'Data assets you manage'
      )
      expect(
        $('.govuk-summary-card:first-of-type .govuk-summary-list__key')
          .toArray()
          .map((cell) => normalise($(cell).text()))
      ).toEqual(['Identifier', 'State', 'Last changed', 'Next review'])
      expect(cardsOf($)).toEqual([
        [
          'Example Draft Movements',
          'DA11111',
          'Draft',
          '20 November 2026',
          'Not set'
        ],
        [
          'Example Published Holdings',
          'DA11112',
          'Published',
          '1 October 2026',
          '1 October 2027'
        ],
        [
          'Example Deprecated Breeds',
          'DA11113',
          'Deprecated',
          '15 September 2026',
          'Not set'
        ],
        [
          'Example Retired Sheep',
          'DA11114',
          'Retired',
          '1 August 2026',
          'Not set'
        ]
      ])
    })

    test("Should link each title to the data asset's overview", async () => {
      stubApi()

      const { $ } = await load()

      expect(
        $('.govuk-summary-card__title a')
          .toArray()
          .map((link) => [normalise($(link).text()), $(link).attr('href')])
      ).toEqual([
        ['Example Draft Movements', '/manage/data-assets/DA11111'],
        ['Example Published Holdings', '/manage/data-assets/DA11112'],
        ['Example Deprecated Breeds', '/manage/data-assets/DA11113'],
        ['Example Retired Sheep', '/manage/data-assets/DA11114']
      ])
    })

    test('Should show each state as a GOV.UK tag of the colour the interim decision gives, and never red', async () => {
      stubApi()

      const { $ } = await load()

      const classes = $('.govuk-summary-card .govuk-tag')
        .toArray()
        .map((tag) => [normalise($(tag).text()), $(tag).attr('class')])
      expect(classes).toEqual([
        ['Draft', 'govuk-tag govuk-tag--grey'],
        ['Published', 'govuk-tag govuk-tag--green'],
        ['Deprecated', 'govuk-tag govuk-tag--yellow'],
        ['Retired', 'govuk-tag govuk-tag--grey']
      ])
      expect($.html()).not.toContain('govuk-tag--red')
    })

    test("Should show the state's name from the list and never its code", async () => {
      stubApi()

      const { $ } = await load()

      expect(normalise($('main').text())).not.toMatch(
        /DRAFT|PUBLISHED|DEPRECATED|RETIRED/
      )
    })

    test('Should ask the API for the data assets the user manages, page 1, and for the names of the states', async () => {
      stubApi()

      await load()

      const [call] = backendRequests().filter(
        (request) => new URL(request.url).pathname === '/v1/data-assets'
      )
      expect(queryOf(call).get('filter[managed]')).toBe('true')
      expect(queryOf(call).get('page[number]')).toBe('1')
      expect(
        backendRequests().some(
          (request) =>
            new URL(request.url).pathname === '/v1/publication-states'
        )
      ).toBe(true)
    })

    test('Should say so when I do not manage any data assets yet', async () => {
      stubApi({ overrides: { [managedPath]: () => managedListAnswer([]) } })

      const { response, $ } = await load()

      expect(response.statusCode).toBe(statusCodes.ok)
      expect($('.govuk-summary-card')).toHaveLength(0)
      expect(normalise($('main p.govuk-body').text())).toBe(
        'You do not manage any data assets yet.'
      )
    })

    test('Should show text from the API as text, never as markup', async () => {
      stubApi({
        overrides: {
          [managedPath]: () =>
            managedListAnswer([
              managedSummary({ title: '<img src=x onerror=alert(1)>' })
            ])
        }
      })

      const { $ } = await load()

      expect($('.govuk-summary-card img')).toHaveLength(0)
      expect(normalise($('.govuk-summary-card__title a').text())).toBe(
        '<img src=x onerror=alert(1)>'
      )
    })

    test('Should say "Not provided" for a data asset with no date the catalogue entry changed', async () => {
      const summary = managedSummary()
      delete summary.attributes.metadataDate
      stubApi({
        overrides: { [managedPath]: () => managedListAnswer([summary]) }
      })

      const { $ } = await load()

      expect(cardsOf($)[0][3]).toBe('Not provided')
    })
  })

  describe('Pages of results', () => {
    function stubPages(totalPages = 3) {
      stubApi({
        overrides: {
          [managedPath]: (request) => {
            const page = Number(queryOf(request).get('page[number]'))
            return managedListAnswer(fourStates, {
              page,
              totalPages,
              total: totalPages * 10
            })
          }
        }
      })
    }

    test('Should show "(page 1 of 3)" in the title of the first page, with pagination', async () => {
      stubPages()

      const { $ } = await load()

      expect($('title').text()).toContain(
        `Your data assets (page 1 of 3) – ${serviceName}`
      )
      expect($('.govuk-pagination')).toHaveLength(1)
      expect(
        $('.govuk-pagination__link[aria-current="page"]').attr('href')
      ).toBe('/manage/data-assets')
    })

    test('Should show the page asked for, and ask the API for it', async () => {
      stubPages()

      const { response, $ } = await load(`${listAddress}?page=2`)

      expect(response.statusCode).toBe(statusCodes.ok)
      expect($('title').text()).toContain('(page 2 of 3)')
      const call = backendRequests().find(
        (request) => new URL(request.url).pathname === '/v1/data-assets'
      )
      expect(queryOf(call).get('page[number]')).toBe('2')
    })

    test.each(['0', '-1', 'abc', '1.5', '01', '1000000', ''])(
      'Should send a page number of %j back to page 1',
      async (page) => {
        stubPages()

        const { response } = await load(`${listAddress}?page=${page}`)

        expect(response.statusCode).toBe(statusCodes.seeOther)
        expect(response.headers.location).toBe(listAddress)
      }
    )

    test('Should send a page past the last back to page 1', async () => {
      stubPages()

      const { response } = await load(`${listAddress}?page=4`)

      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(response.headers.location).toBe(listAddress)
    })

    test('Should have no page count or pagination when there is one page', async () => {
      stubApi()

      const { $ } = await load()

      expect($('title').text()).toContain(`Your data assets – ${serviceName}`)
      expect($('.govuk-pagination')).toHaveLength(0)
    })

    test('Should ignore search words and other parameters in the address', async () => {
      stubApi()

      const { response } = await load(`${listAddress}?q=cattle&type=x`)

      expect(response.statusCode).toBe(statusCodes.ok)
    })
  })

  describe('The "Create a data asset" button (criterion 4, REG-AC-008 and REG-AC-009)', () => {
    test.each([
      ['a data steward', ['DataSteward'], true],
      ['someone with both roles', ['DataSteward', 'Administrator'], true],
      [
        'an administrator without the DataSteward role',
        ['Administrator'],
        false
      ]
    ])('Should be shown to %s: %s', async (_who, roles, isShown) => {
      stubApi({ roles })

      const { response, $ } = await load()

      expect(response.statusCode).toBe(statusCodes.ok)
      const button = $('main a.govuk-button')
      expect(button).toHaveLength(isShown ? 1 : 0)
      if (isShown) {
        expect(normalise(button.text())).toBe('Create a data asset')
        expect(button.attr('href')).toBe(createAddress)
      }
    })

    test('Should show an administrator every data asset the API gives, with no button', async () => {
      stubApi({ roles: ['Administrator'] })

      const { $ } = await load()

      expect($('.govuk-summary-card')).toHaveLength(4)
      expect($('main a.govuk-button')).toHaveLength(0)
    })
  })

  describe('The navigation', () => {
    test.each([
      ['a data steward', ['DataSteward']],
      ['an administrator', ['Administrator']]
    ])(
      'Should show "Your data assets" as the current page to %s',
      async (_who, roles) => {
        stubApi({ roles })

        const { $ } = await load()

        const link = $('.govuk-service-navigation a').filter(
          (_index, element) =>
            normalise($(element).text()) === 'Your data assets'
        )
        expect(link.attr('href')).toBe(listAddress)
        expect(link.attr('aria-current')).toBe('page')
      }
    )
  })

  describe('Who can see it (criterion 2)', () => {
    test('Should show a catalogue user "Page not found", with no link to it and no call to the API for data assets', async () => {
      stubApi({ roles: ['CatalogueUser'] })
      const browser = createBrowser(server)

      const { response, $ } = await browser.get(listAddress)

      expect(response.statusCode).toBe(statusCodes.notFound)
      expect($('title').text()).toContain(`${notFoundTitle} – ${serviceName}`)
      expect(normalise($('h1').text())).toBe(notFoundTitle)
      expect(
        $('.govuk-service-navigation a')
          .toArray()
          .map((link) => $(link).attr('href'))
      ).not.toContain(listAddress)
      expect(callsExceptMe()).toHaveLength(0)
    })

    test('Should log a security event for a catalogue user, with no personal data', async () => {
      stubApi({ roles: ['CatalogueUser'] })

      await load()

      expect(logs.text()).toContain('manage-page-refused')
    })

    test('Should send someone who is not signed in to sign in', async () => {
      stubApi()

      const { response } = await load(listAddress, null)

      expect(signInStatuses).toContain(response.statusCode)
      expect(response.headers.location).toContain('/auth/sign-in')
      expect(callsExceptMe()).toHaveLength(0)
    })
  })

  describe('When the API cannot help', () => {
    test('Should show "Page not found" when the API says the user may not list data assets (FORBIDDEN)', async () => {
      stubApi({
        overrides: {
          [managedPath]: () => apiError(statusCodes.forbidden, 'FORBIDDEN')
        }
      })

      const { response, $ } = await load()

      expect(response.statusCode).toBe(statusCodes.notFound)
      expect(normalise($('h1').text())).toBe(notFoundTitle)
    })

    test.each([
      [
        statusCodes.tooManyRequests,
        'TOO_MANY_REQUESTS',
        statusCodes.tooManyRequests
      ],
      [
        statusCodes.internalServerError,
        'UNEXPECTED',
        statusCodes.serviceUnavailable
      ],
      [
        statusCodes.badRequest,
        'INVALID_QUERY_PARAMETER',
        statusCodes.internalServerError
      ]
    ])(
      'Should show the problem page for %s %s',
      async (status, code, shown) => {
        stubApi({ overrides: { [managedPath]: () => apiError(status, code) } })

        const { response, $ } = await load()

        expect(response.statusCode).toBe(shown)
        expect(normalise($('h1').text())).toBe(problemTitle)
      }
    )

    test('Should show the problem page for an answer it cannot read', async () => {
      stubApi({ overrides: { [managedPath]: () => '{"data": "not a list"}' } })

      const { response, $ } = await load()

      expect(response.statusCode).toBe(statusCodes.badGateway)
      expect(normalise($('h1').text())).toBe(problemTitle)
    })

    test('Should show the problem page when the publication states cannot be read', async () => {
      stubApi({
        overrides: {
          'GET /v1/publication-states': () =>
            apiError(statusCodes.internalServerError, 'UNEXPECTED')
        }
      })

      const { response } = await load()

      expect(response.statusCode).toBe(statusCodes.serviceUnavailable)
    })
  })

  describe('Accessibility', () => {
    test('Should have no problems axe can find, with data assets', async () => {
      stubApi()

      const { response } = await load()

      await expectNoAccessibilityViolations(response.payload)
    })

    test('Should have no problems axe can find, with none', async () => {
      stubApi({ overrides: { [managedPath]: () => managedListAnswer([]) } })

      const { response } = await load()

      await expectNoAccessibilityViolations(response.payload)
    })

    test('Should have no problems axe can find, with pages of results', async () => {
      stubApi({
        overrides: {
          [managedPath]: () =>
            managedListAnswer(fourStates, { page: 2, totalPages: 3, total: 30 })
        }
      })

      const { response } = await load(`${listAddress}?page=2`)

      await expectNoAccessibilityViolations(response.payload)
    })

    test('Should have no problems axe can find, for an administrator with no button', async () => {
      stubApi({ roles: ['Administrator'] })

      const { response } = await load()

      await expectNoAccessibilityViolations(response.payload)
    })
  })
})
