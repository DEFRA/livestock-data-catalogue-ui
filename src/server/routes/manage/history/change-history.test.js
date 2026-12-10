import { statusCodes } from '#/server/common/constants/status-codes.js'
import { clearReferenceDataCache } from '#/server/common/helpers/catalogue-api/reference-data.js'
import { createServer } from '#/server/server.js'
import { captureLogs, normalise } from '#/test-helpers/admin.js'
import { expectNoAccessibilityViolations } from '#/test-helpers/axe.js'
import { createBrowser } from '#/test-helpers/browser.js'
import { backendRequests } from '#/test-helpers/catalogue-api.js'
import { apiError } from '#/test-helpers/catalogue-stubs.js'
import {
  base,
  changeEntry,
  changesPath,
  historyAddress,
  stubHistoryApi,
  updateFrequencyChange
} from '#/test-helpers/history.js'
import {
  completeDocument,
  dataAssetPath
} from '#/test-helpers/manage-data-asset.js'
import { asFetchResponse, exampleResponse } from '#/test-helpers/openapi.js'

/**
 * The change history (UI-PAGES.md section 5.17, journeys 2 and 3 criteria 22 and
 * 23, CAT-NFR-025, D27, D41): every material change and action, newest first, in
 * pages, each made by "[name], [role]", with old and new values for lists and
 * items, and times in GOV.UK style in London. For managers only.
 */

const title = 'Example Animal Movements'
const notFoundTitle = 'Page not found'
const problemTitle = 'Sorry, there is a problem with the service'

describe('Change history (UI-PAGES.md section 5.17)', () => {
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

  const historyReads = () =>
    backendRequests().filter(
      (request) => new URL(request.url).pathname === changesPath
    )

  /** The rows of the table: when, what changed (each line) and who */
  function rowsOf($) {
    return $('.govuk-table tbody tr')
      .toArray()
      .map((row) => {
        const [when, change, who] = $(row).find('td').toArray()
        return {
          when: normalise($(when).text()),
          lines: $(change).find('li').length
            ? $(change)
                .find('li')
                .toArray()
                .map((line) => normalise($(line).text()))
            : [normalise($(change).text())],
          madeBy: normalise($(who).text())
        }
      })
  }

  describe('The page', () => {
    test('Should show the heading, the tested paragraph and a table with its caption, newest first', async () => {
      stubHistoryApi()

      const { response, $ } = await createBrowser(server).get(historyAddress)

      expect(response.statusCode).toBe(statusCodes.ok)
      expect($('title').text()).toContain(
        `Change history: ${title} – Livestock Data Catalogue`
      )
      expect($('h1')).toHaveLength(1)
      expect(normalise($('h1').text())).toBe('Change history')
      expect(normalise($('.govuk-caption-l').text())).toBe(title)
      expect($('.govuk-back-link').attr('href')).toBe(base)
      expect(normalise($('main p.govuk-body').first().text())).toBe(
        "Material changes only: anything needed to publish, who is responsible, the data asset's states and its distributions."
      )
      const caption = $('.govuk-table__caption')
      expect(normalise(caption.text())).toBe('Changes, newest first')
      expect(caption.hasClass('govuk-table__caption--m')).toBe(true)
      expect(
        $('.govuk-table').hasClass('govuk-table--small-text-until-tablet')
      ).toBe(true)
      expect(
        $('.govuk-table thead th')
          .toArray()
          .map((cell) => normalise($(cell).text()))
      ).toEqual(['Date and time', 'Change', 'Made by'])
      await expectNoAccessibilityViolations(response.payload)
    })

    test("Should show each entry as the API sends it, newest first, with the plan's example of a change", async () => {
      stubHistoryApi({
        entries: [
          changeEntry({
            number: 3,
            at: '2026-11-26T14:30:00.000Z',
            attributes: [updateFrequencyChange]
          }),
          changeEntry({
            number: 2,
            code: 'PUBLISHED',
            role: 'CATALOGUE_ADMINISTRATOR',
            name: 'Example Administrator',
            at: '2026-11-25T10:38:00.000Z'
          }),
          changeEntry({
            number: 1,
            code: 'CREATED',
            at: '2026-11-24T09:00:00.000Z'
          })
        ]
      })

      const { $ } = await createBrowser(server).get(historyAddress)

      expect(rowsOf($)).toEqual([
        {
          when: '26 November 2026, 2:30pm',
          lines: ['Update frequency changed from Weekly to Daily'],
          madeBy: 'Example Steward, data steward'
        },
        {
          when: '25 November 2026, 10:38am',
          lines: ['Published'],
          madeBy: 'Example Administrator, catalogue administrator'
        },
        {
          when: '24 November 2026, 9am',
          lines: ['Created'],
          madeBy: 'Example Steward, data steward'
        }
      ])
    })

    test('Should say a removed distribution, which the history must record (criterion 22)', async () => {
      stubHistoryApi({
        entries: [
          changeEntry({
            items: [
              {
                memberName: 'distributions',
                changeKindCode: 'REMOVED',
                itemName: 'Movements API'
              }
            ]
          })
        ]
      })

      const { $ } = await createBrowser(server).get(historyAddress)

      expect(rowsOf($)[0].lines).toEqual(['Distribution Movements API removed'])
    })

    test('Should show old and new values for lists and items (criterion 23)', async () => {
      stubHistoryApi({
        entries: [
          changeEntry({
            attributes: [
              {
                attributeName: 'categories',
                previousValue: ['Animal health', 'Movements'],
                newValue: ['Movements']
              },
              {
                attributeName: 'validToDate',
                previousValue: null,
                newValue: '2027-03-31'
              },
              {
                attributeName: 'reviewFrequencyMonthQuantity',
                previousValue: 12,
                newValue: null
              }
            ],
            items: [
              {
                memberName: 'keywords',
                changeKindCode: 'ADDED',
                itemName: 'Cattle'
              },
              {
                memberName: 'distributions',
                changeKindCode: 'CHANGED',
                itemName: 'Movements API',
                attributeChanges: [
                  {
                    attributeName: 'format',
                    previousValue: 'CSV',
                    newValue: 'JSON'
                  }
                ]
              }
            ]
          })
        ]
      })

      const { $ } = await createBrowser(server).get(historyAddress)

      expect(rowsOf($)[0].lines).toEqual([
        'Categories changed from Animal health, Movements to Movements',
        'Valid to date set to 31 March 2027',
        'Review frequency removed (it was 12)',
        'Keyword Cattle added',
        'Distribution Movements API: Format changed from CSV to JSON'
      ])
      expect($('.govuk-table td ul.govuk-list li')).toHaveLength(5)
    })

    test('Should cut each old and new value to 100 characters with an ellipsis', async () => {
      stubHistoryApi({
        entries: [
          changeEntry({
            attributes: [
              {
                attributeName: 'description',
                previousValue: 'old words '.repeat(30),
                newValue: 'new words '.repeat(30)
              }
            ]
          })
        ]
      })

      const { $ } = await createBrowser(server).get(historyAddress)

      const [line] = rowsOf($)[0].lines
      expect(line).toMatch(
        /^Description changed from old words.*… to new words.*…$/
      )
      expect(line.length).toBeLessThan(260)
    })

    test('Should show the time in London, an hour ahead of UTC in summer, and midday and midnight as words', async () => {
      stubHistoryApi({
        entries: [
          changeEntry({ number: 3, at: '2026-07-01T09:38:00.000Z' }),
          changeEntry({ number: 2, at: '2026-12-08T12:00:00.000Z' }),
          changeEntry({ number: 1, at: '2026-12-08T00:00:00.000Z' })
        ]
      })

      const { $ } = await createBrowser(server).get(historyAddress)

      expect(rowsOf($).map(({ when }) => when)).toEqual([
        '1 July 2026, 10:38am',
        '8 December 2026, midday',
        '8 December 2026, midnight'
      ])
    })

    test('Should say "Time not available" when the time is not one it can read, rather than fail', async () => {
      stubHistoryApi({ entries: [changeEntry({ at: 'soon' })] })

      const { response, $ } = await createBrowser(server).get(historyAddress)

      expect(response.statusCode).toBe(statusCodes.ok)
      expect(rowsOf($)[0].when).toBe('Time not available')
    })

    test.each([
      ['found', 'Example Steward', 'Example Steward, data steward'],
      ['unavailable', null, 'Name not available, data steward'],
      ['notFound', null, 'No longer in Microsoft Entra ID, data steward']
    ])(
      'Should say who made it as "[name], [role]" when the directory says %s',
      async (status, name, expected) => {
        stubHistoryApi({ entries: [changeEntry({ status, name })] })

        const { $ } = await createBrowser(server).get(historyAddress)

        expect(rowsOf($)[0].madeBy).toBe(expected)
      }
    )

    test("Should show the contract's example of an entry the service made itself, such as adding a starting record, as made by the service, with no name and no role of a person", async () => {
      stubHistoryApi({
        overrides: {
          [`GET ${changesPath}`]: () =>
            asFetchResponse(
              exampleResponse(
                '/v1/data-assets/{dataAssetIdentifier}/changes',
                'get',
                200,
                'madeByTheService'
              )
            )
        }
      })

      const { response, $ } = await createBrowser(server).get(historyAddress)

      expect(response.statusCode).toBe(statusCodes.ok)
      expect(rowsOf($)).toEqual([
        {
          when: '10 December 2026, 9am',
          lines: [
            'Created',
            'Title set to Example Starting Data Asset',
            'Description set to An example data asset the service added itself',
            'Owning organisation set to Example Agency'
          ],
          madeBy: 'Livestock Data Catalogue (automatic change)'
        }
      ])
      expect(normalise($('main').text())).not.toContain('Name not available')
      await expectNoAccessibilityViolations(response.payload)
    })

    test('Should name the person when an entry with the role SYSTEM comes with a name, so it never hides who made the change', async () => {
      stubHistoryApi({
        entries: [
          changeEntry({
            role: 'SYSTEM',
            name: 'Example Steward',
            status: 'notApplicable'
          })
        ]
      })

      const { $ } = await createBrowser(server).get(historyAddress)

      expect(rowsOf($)[0].madeBy).toBe('Example Steward, system')
    })

    test('Should say there is nothing to show when the history is empty', async () => {
      stubHistoryApi({ entries: [] })

      const { response, $ } = await createBrowser(server).get(historyAddress)

      expect(response.statusCode).toBe(statusCodes.ok)
      expect($('.govuk-table')).toHaveLength(0)
      expect(normalise($('main').text())).toContain(
        'There are no changes to show.'
      )
      await expectNoAccessibilityViolations(response.payload)
    })

    test.each(['DRAFT', 'PUBLISHED', 'DEPRECATED', 'RETIRED'])(
      'Should show it for a %s data asset, because managers see it in every state',
      async (state) => {
        stubHistoryApi({ document: completeDocument({ state }) })

        const { response, $ } = await createBrowser(server).get(historyAddress)

        expect(response.statusCode).toBe(statusCodes.ok)
        expect(rowsOf($)).toHaveLength(1)
      }
    )

    test('Should let an administrator who manages the data asset see it', async () => {
      stubHistoryApi({ roles: ['Administrator'] })

      const { response } = await createBrowser(server).get(historyAddress)

      expect(response.statusCode).toBe(statusCodes.ok)
    })

    test('Should escape a name, a title and a value, whatever the API sends', async () => {
      const document = completeDocument({ state: 'PUBLISHED' })
      document.data.attributes.titleName = '<img src=x onerror=alert(1)>'
      stubHistoryApi({
        document,
        entries: [
          changeEntry({
            name: '<script>alert(2)</script>',
            attributes: [
              {
                attributeName: 'description',
                previousValue: '<b>old</b>',
                newValue: '<i>new</i>'
              }
            ],
            items: [
              {
                memberName: 'keywords',
                changeKindCode: 'ADDED',
                itemName: '<u>Cattle</u>'
              }
            ]
          })
        ]
      })

      const { response, $ } = await createBrowser(server).get(historyAddress)

      expect(response.payload).not.toContain('<img src=x')
      expect(response.payload).not.toContain('<script>alert')
      expect(response.payload).not.toContain('<b>old</b>')
      expect(response.payload).not.toContain('<u>Cattle</u>')
      expect($('.govuk-table').text()).toContain('<script>alert(2)</script>')
      expect($('.govuk-table').text()).toContain('<u>Cattle</u>')
    })

    test('Should let a long word in any cell break, so the table fits a 320 px screen (WCAG 1.4.10, measured in reflow-pages.test.js)', async () => {
      stubHistoryApi({ entries: [changeEntry(), changeEntry({ number: 2 })] })

      const { $ } = await createBrowser(server).get(historyAddress)

      const cells = $('.govuk-table tbody td').toArray()
      expect(cells).toHaveLength(6)
      for (const cell of cells) {
        expect($(cell).hasClass('app-break-anywhere')).toBe(true)
      }
    })

    test('Should keep names out of every log', async () => {
      stubHistoryApi({
        entries: [changeEntry({ name: 'Example Person Who Changed It' })]
      })

      await createBrowser(server).get(historyAddress)

      expect(logs.text()).not.toContain('Example Person Who Changed It')
    })
  })

  describe('Pages (10 to a page)', () => {
    test('Should ask for the first page, and say there is one page in the title only when there is more than one', async () => {
      const state = stubHistoryApi({ totalPages: 1 })

      const { $ } = await createBrowser(server).get(historyAddress)

      expect(state.reads).toEqual([1])
      expect($('title').text()).toContain(`Change history: ${title} –`)
      expect($('title').text()).not.toContain('(page')
      expect($('.govuk-pagination')).toHaveLength(0)
    })

    test('Should say which page it is in the title, on the first page too, and have GOV.UK pagination', async () => {
      stubHistoryApi({ totalPages: 3 })

      const { response, $ } = await createBrowser(server).get(historyAddress)

      expect($('title').text()).toContain(
        `Change history: ${title} (page 1 of 3) – Livestock Data Catalogue`
      )
      expect($('.govuk-pagination__item--current').text().trim()).toBe('1')
      expect($('.govuk-pagination__next a').attr('href')).toBe(
        `${historyAddress}?page=2`
      )
      expect($('.govuk-pagination__prev')).toHaveLength(0)
      await expectNoAccessibilityViolations(response.payload)
    })

    test('Should ask the API for the page the user opens, and link back to the first page without a query', async () => {
      const state = stubHistoryApi({ totalPages: 3 })

      const { $ } = await createBrowser(server).get(`${historyAddress}?page=2`)

      expect(state.reads).toEqual([2])
      expect($('title').text()).toContain('(page 2 of 3)')
      expect($('.govuk-pagination__prev a').attr('href')).toBe(historyAddress)
      expect($('.govuk-pagination__next a').attr('href')).toBe(
        `${historyAddress}?page=3`
      )
    })

    test.each(['0', '-1', 'abc', '1.5', '01', '9999999'])(
      'Should go back to the first page for the page number %s, and read nothing of the history',
      async (page) => {
        const state = stubHistoryApi({ totalPages: 3 })

        const { response } = await createBrowser(server).get(
          `${historyAddress}?page=${page}`
        )

        expect(response.statusCode).toBe(statusCodes.seeOther)
        expect(response.headers.location).toBe(historyAddress)
        expect(state.reads).toEqual([])
      }
    )

    test('Should go back to the first page for a page past the last', async () => {
      stubHistoryApi({ totalPages: 3 })

      const { response } = await createBrowser(server).get(
        `${historyAddress}?page=4`
      )

      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(response.headers.location).toBe(historyAddress)
    })

    test('Should treat page 1 of an empty history as the only page', async () => {
      stubHistoryApi({ entries: [], totalPages: 0 })

      const { response } = await createBrowser(server).get(
        `${historyAddress}?page=1`
      )

      expect(response.statusCode).toBe(statusCodes.ok)
    })
  })

  describe('Who can see it (criterion 23)', () => {
    test('Should show a catalogue user "Page not found", and read nothing', async () => {
      stubHistoryApi({ roles: ['CatalogueUser'] })

      const { response, $ } = await createBrowser(server).get(historyAddress)

      expect(response.statusCode).toBe(statusCodes.notFound)
      expect(normalise($('h1').text())).toBe(notFoundTitle)
      expect(callsExceptMe()).toHaveLength(0)
      expect(logs.text()).toContain('manage-page-refused')
    })

    test('Should show "Page not found" for a data asset the user does not manage, and never ask for its history, which holds names', async () => {
      stubHistoryApi({
        document: completeDocument({
          state: 'PUBLISHED',
          permissions: { canManage: false }
        })
      })

      const { response, $ } = await createBrowser(server).get(historyAddress)

      expect(response.statusCode).toBe(statusCodes.notFound)
      expect(normalise($('h1').text())).toBe(notFoundTitle)
      expect(historyReads()).toHaveLength(0)
      expect(logs.text()).toContain('manage-page-refused')
    })

    test.each([
      ['NOT_FOUND', statusCodes.notFound],
      ['FORBIDDEN', statusCodes.forbidden]
    ])(
      'Should show "Page not found" when the API says %s for the data asset',
      async (code, status) => {
        stubHistoryApi({
          overrides: { [`GET ${dataAssetPath}`]: () => apiError(status, code) }
        })

        const { response } = await createBrowser(server).get(historyAddress)

        expect(response.statusCode).toBe(statusCodes.notFound)
        expect(historyReads()).toHaveLength(0)
      }
    )

    test.each([
      ['NOT_FOUND', statusCodes.notFound],
      ['FORBIDDEN', statusCodes.forbidden]
    ])(
      'Should show "Page not found" when the API says %s for the history',
      async (code, status) => {
        stubHistoryApi({
          overrides: { [`GET ${changesPath}`]: () => apiError(status, code) }
        })

        const { response, $ } = await createBrowser(server).get(historyAddress)

        expect(response.statusCode).toBe(statusCodes.notFound)
        expect(normalise($('h1').text())).toBe(notFoundTitle)
      }
    )

    test.each(['da11111', 'DA1111', 'DA1111I', '%2e%2e'])(
      'Should show "Page not found" for the identifier %s, with no call to the API',
      async (bad) => {
        stubHistoryApi()

        const { response } = await createBrowser(server).get(
          `/manage/data-assets/${bad}/history`
        )

        expect(response.statusCode).toBe(statusCodes.notFound)
        expect(callsExceptMe()).toHaveLength(0)
      }
    )

    test('Should send someone who is not signed in to sign in', async () => {
      stubHistoryApi()

      const { response } = await createBrowser(server, null).get(historyAddress)

      expect([statusCodes.found, statusCodes.seeOther]).toContain(
        response.statusCode
      )
      expect(response.headers.location).toContain('/auth/sign-in')
      expect(callsExceptMe()).toHaveLength(0)
    })

    test('Should show "Page not found" for a POST, from a catalogue user and from a manager, because the page changes nothing', async () => {
      stubHistoryApi({ roles: ['CatalogueUser'] })
      const catalogueUser = createBrowser(server)
      await catalogueUser.get(historyAddress)
      const refused = await catalogueUser.post(historyAddress, {})

      stubHistoryApi()
      const manager = createBrowser(server)
      await manager.get(historyAddress)
      const posted = await manager.post(historyAddress, {})

      expect(refused.response.statusCode).toBe(statusCodes.notFound)
      expect(posted.response.statusCode).toBe(statusCodes.notFound)
    })
  })

  describe('When the API cannot answer', () => {
    test('Should show the problem page when the history cannot be read', async () => {
      stubHistoryApi({
        overrides: {
          [`GET ${changesPath}`]: () => apiError(500, 'UNEXPECTED')
        }
      })

      const { response, $ } = await createBrowser(server).get(historyAddress)

      expect(response.statusCode).toBe(statusCodes.serviceUnavailable)
      expect(normalise($('h1').text())).toBe(problemTitle)
    })

    test.each([
      [
        'a person with the status notApplicable',
        'DATA_STEWARD',
        'notApplicable'
      ],
      ['the service with the status found', 'SYSTEM', 'found']
    ])(
      'Should show the problem page when an entry says %s, which cannot both be true, rather than show who made it',
      async (_what, role, status) => {
        stubHistoryApi({
          entries: [changeEntry({ role, status, name: null })]
        })

        const { response, $ } = await createBrowser(server).get(historyAddress)

        expect(response.statusCode).toBe(statusCodes.badGateway)
        expect(normalise($('h1').text())).toBe(problemTitle)
        expect(normalise($('main').text())).not.toContain('Livestock Data')
      }
    )

    test('Should show the problem page when the history is not one the UI can read', async () => {
      const state = stubHistoryApi()
      state.entries = [{ type: 'dataAssets', id: 'x' }]

      const { response, $ } = await createBrowser(server).get(historyAddress)

      expect(response.statusCode).toBe(statusCodes.badGateway)
      expect(normalise($('h1').text())).toBe(problemTitle)
    })
  })
})
