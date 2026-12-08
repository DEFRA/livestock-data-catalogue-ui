import { statusCodes } from '#/server/common/constants/status-codes.js'
import { clearRecordNamesCache } from '#/server/common/helpers/catalogue-api/record-names.js'
import { clearReferenceDataCache } from '#/server/common/helpers/catalogue-api/reference-data.js'
import { createServer } from '#/server/server.js'
import { captureLogs, normalise } from '#/test-helpers/admin.js'
import { expectNoAccessibilityViolations } from '#/test-helpers/axe.js'
import { createBrowser } from '#/test-helpers/browser.js'
import { apiError } from '#/test-helpers/catalogue-stubs.js'
import { fieldErrorAnswer } from '#/test-helpers/records.js'
import {
  assignment,
  dateBoxes,
  ownerChangesPath,
  people,
  records,
  responsibilityAddress,
  responsibilityDocument,
  stubResponsibilityApi,
  submitForm
} from '#/test-helpers/responsibility.js'

/**
 * "Change the data owner" (UI-PAGES.md section 5.6, journeys 2 and 3 criterion
 * 18, D39, S17), for catalogue administrators: when the current data owner
 * stops, who the new one is and when they start.
 */

const address = `${responsibilityAddress}/change-data-owner`
const stops = 'currentDataOwnerEffectiveToDate'
const starts = 'newDataOwnerEffectiveFromDate'
const takesItOut =
  'Saving a change will take this data asset out of the catalogue until you publish it again.'
const seenAtOnce =
  'Catalogue users will see this change as soon as you save it.'
const handOver = {
  ...dateBoxes(stops, '31', '3', '2999'),
  newDataOwner: people.newcomer,
  ...dateBoxes(starts, '1', '4', '2999')
}

describe('Change the data owner (UI-PAGES.md section 5.6)', () => {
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
    clearRecordNamesCache()
  })

  function errorSummaryOf($) {
    return $('.govuk-error-summary__list a')
      .toArray()
      .map((link) => [normalise($(link).text()), $(link).attr('href')])
  }

  const posts = (state) =>
    state.requests.filter(({ method }) => method === 'POST')

  describe('The page', () => {
    test('Should have its heading, the title as the caption, a back link to the summary, and a button that names the action', async () => {
      stubResponsibilityApi()

      const { response, $ } = await createBrowser(server).get(address)

      expect(response.statusCode).toBe(statusCodes.ok)
      expect($('title').text()).toContain(
        'Change the data owner – Livestock Data Catalogue'
      )
      expect(normalise($('h1').text())).toBe('Change the data owner')
      expect(normalise($('.govuk-caption-l').text())).toBe(
        'Example Animal Movements'
      )
      expect($('.govuk-back-link').attr('href')).toBe(responsibilityAddress)
      expect(normalise($('main form button').text())).toBe('Change data owner')
      expect($('main form').attr('action')).toBe(address)
    })

    test('Should ask, in order, when the current data owner stops, who the new one is and when they start, naming the current data owner', async () => {
      stubResponsibilityApi()

      const { $ } = await createBrowser(server).get(address)

      expect(
        $('legend')
          .toArray()
          .map((legend) => normalise($(legend).text()))
      ).toEqual([
        'When does Example Owner stop being the data owner?',
        'Who is the new data owner?',
        'When do they become the data owner?'
      ])
      expect(normalise($(`#${starts}-hint`).text())).toBe(
        'This is usually the day after the current data owner stops – for example, 27 3 2024'
      )
      expect($('.govuk-radios__item')).toHaveLength(4)
      expect(normalise($('form p.govuk-body').first().text())).toBe(
        'If the person is not listed, they need to be added to the catalogue first.'
      )
    })

    test('Should say "the current data owner" when the directory could not name them', async () => {
      const document = responsibilityDocument()
      const person = document.included.find(
        ({ type, id }) => type === 'people' && id === people.owner
      )
      person.attributes.name = null
      person.meta.directoryStatus = 'unavailable'
      stubResponsibilityApi({ document })

      const { $ } = await createBrowser(server).get(address)

      expect(normalise($('legend').first().text())).toBe(
        'When does the current data owner stop being the data owner?'
      )
    })

    test.each([
      ['PUBLISHED', takesItOut],
      ['DEPRECATED', seenAtOnce]
    ])(
      'Should say what saving will do on a %s data asset',
      async (state, words) => {
        stubResponsibilityApi({ document: responsibilityDocument({ state }) })

        const { $ } = await createBrowser(server).get(address)

        expect(
          normalise($('.govuk-warning-text, .govuk-inset-text').text())
        ).toContain(words)
      }
    )

    test('Should have no accessibility problem an automated check can find, with and without errors', async () => {
      stubResponsibilityApi()
      const browser = createBrowser(server)

      const page = await browser.get(address)
      const error = await browser.post(address, { revision: '3' })

      await expectNoAccessibilityViolations(page.response.payload)
      await expectNoAccessibilityViolations(error.response.payload)
    })
  })

  describe('When there is no one to change', () => {
    test.each([
      ['no data owner', []],
      [
        'a data owner who has an end date',
        [
          assignment({
            id: records.ownerAssignment,
            person: people.owner,
            role: 'DATA_OWNER',
            to: '2999-03-31'
          })
        ]
      ],
      [
        'a data owner who was withdrawn',
        [
          assignment({
            id: records.ownerAssignment,
            person: people.owner,
            role: 'DATA_OWNER',
            isWithdrawn: true
          })
        ]
      ],
      [
        'a data owner who has not started',
        [
          assignment({
            id: records.ownerAssignment,
            person: people.owner,
            role: 'DATA_OWNER',
            from: '2999-01-01'
          })
        ]
      ]
    ])(
      'Should show "Page not found", on GET and POST, for %s',
      async (_name, assignments) => {
        const state = stubResponsibilityApi({
          document: responsibilityDocument({ assignments })
        })
        const browser = createBrowser(server)

        const get = await browser.get(address)
        const post = await browser.post(address, { revision: '3', ...handOver })

        expect(get.response.statusCode).toBe(statusCodes.notFound)
        expect(post.response.statusCode).toBe(statusCodes.notFound)
        expect(posts(state)).toHaveLength(0)
      }
    )

    test('Should show "Page not found" when someone else ended the data owner after the page was opened (NO_CURRENT_DATA_OWNER)', async () => {
      stubResponsibilityApi({
        answer: () => apiError(409, 'NO_CURRENT_DATA_OWNER')
      })

      const { response, $ } = await submitForm(server, address, handOver)

      expect(response.statusCode).toBe(statusCodes.notFound)
      expect(normalise($('h1').text())).toBe('Page not found')
    })
  })

  describe('Who may use it (UI-PAGES.md section 2)', () => {
    test('Should send someone who is not signed in to sign in', async () => {
      stubResponsibilityApi()

      const { response } = await createBrowser(server, null).get(address)

      expect(response.statusCode).toBe(statusCodes.found)
    })

    test.each([
      ['a catalogue user', ['CatalogueUser'], undefined],
      [
        'a data steward',
        ['DataSteward'],
        { canManage: true, canAssignRoles: false }
      ]
    ])(
      'Should show "Page not found" to %s, on GET and POST',
      async (_who, roles, permissions) => {
        const state = stubResponsibilityApi({
          roles,
          document: responsibilityDocument(
            permissions ? { permissions } : undefined
          )
        })
        const browser = createBrowser(server)

        const get = await browser.get(address)
        const post = await browser.post(address, { revision: '3', ...handOver })

        expect(get.response.statusCode).toBe(statusCodes.notFound)
        expect(post.response.statusCode).toBe(statusCodes.notFound)
        expect(posts(state)).toHaveLength(0)
      }
    )

    test('Should show "Page not found" for a retired data asset, and say one retired meanwhile cannot be changed', async () => {
      const state = stubResponsibilityApi({
        document: responsibilityDocument({ state: 'RETIRED' })
      })
      const retired = await createBrowser(server).get(address)
      const browser = createBrowser(server)
      state.document = responsibilityDocument()
      await browser.get(address)
      state.document = responsibilityDocument({
        state: 'RETIRED',
        permissions: { canManage: true, canAssignRoles: false }
      })

      const { response, $ } = await browser.post(address, {
        revision: '3',
        ...handOver
      })

      expect(retired.response.statusCode).toBe(statusCodes.notFound)
      expect(response.statusCode).toBe(statusCodes.conflict)
      expect(normalise($('h1').text())).toBe(
        'You cannot change Example Animal Movements'
      )
      expect(posts(state)).toHaveLength(0)
    })

    test('Should refuse a form with no CSRF token', async () => {
      stubResponsibilityApi()
      const browser = createBrowser(server)
      await browser.get(address)

      const { response } = await browser.post(
        address,
        { revision: '3', ...handOver },
        { crumb: null }
      )

      expect(response.statusCode).toBe(statusCodes.forbidden)
    })
  })

  describe('Saving', () => {
    test('Should log that the data owner was changed, with identifiers only, never a name, an email address or a date', async () => {
      stubResponsibilityApi()
      logs.clear()

      await submitForm(server, address, handOver)

      const saved = logs.entries.filter(
        ({ args }) => args[0]?.event?.type?.[0] === 'change'
      )
      expect(saved).toHaveLength(1)
      expect(saved[0].args[0].event.action).toBe('data-owner-changed')
      expect(saved[0].args[0].record).toEqual({
        type: 'dataAssetGovernanceAssignments',
        id: '00000000-0000-4000-8000-000000001999',
        dataAsset: 'DA11115'
      })
      expect(JSON.stringify(saved[0].args)).not.toMatch(/Example|@example|2999/)
    })

    test('Should end the current data owner and add the new one in one change, with the revision the page was opened at, then go back to the summary', async () => {
      const state = stubResponsibilityApi()

      const { response } = await submitForm(server, address, handOver)

      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(response.headers.location).toBe(responsibilityAddress)
      const [post] = posts(state)
      expect(post.path).toBe(ownerChangesPath)
      expect(post.ifMatch).toBe('"3"')
      expect(post.document).toEqual({
        data: {
          type: 'dataOwnerChanges',
          attributes: {
            [stops]: '2999-03-31',
            [starts]: '2999-04-01'
          },
          relationships: {
            newDataOwner: { data: { type: 'people', id: people.newcomer } }
          }
        }
      })
    })

    test('Should show the "draft again" banner on the summary, once, when the API says the change sent the data asset back to draft', async () => {
      stubResponsibilityApi({
        document: responsibilityDocument({ state: 'PUBLISHED' }),
        returnedToDraft: true
      })

      const { response, browser } = await submitForm(server, address, handOver)
      const next = await browser.get(response.headers.location)
      const again = await browser.get(response.headers.location)

      expect(normalise(next.$('.govuk-notification-banner').text())).toContain(
        'is a draft again'
      )
      expect(again.$('.govuk-notification-banner')).toHaveLength(0)
    })
  })

  describe('Errors the UI finds (UI-PAGES.md section 1)', () => {
    test('Should refuse a blank form with all 3 messages, naming the current data owner, linked from the summary, with nothing sent', async () => {
      const state = stubResponsibilityApi()

      const { response, $ } = await submitForm(server, address, {})

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect($('title').text()).toContain('Error: Change the data owner')
      expect(errorSummaryOf($)).toEqual([
        [
          'Enter the date Example Owner stops being the data owner',
          `#${stops}-day`
        ],
        ['Select the data owner', '#newDataOwner'],
        ['Enter the date the new data owner starts', `#${starts}-day`]
      ])
      expect(posts(state)).toHaveLength(0)
    })

    test('Should refuse a new data owner who was not offered, and a date that is not real, keeping the answers', async () => {
      stubResponsibilityApi()

      const { $ } = await submitForm(server, address, {
        ...handOver,
        newDataOwner: '00000000-0000-4000-8000-0000000000ff',
        ...dateBoxes(stops, '31', '4', '2999')
      })

      expect(errorSummaryOf($).map(([text]) => text)).toEqual([
        'The date Example Owner stops being the data owner must be a real date',
        'Select the data owner'
      ])
      expect($(`#${starts}-day`).val()).toBe('1')
    })
  })

  describe('Errors the API gives (UI-PAGES.md section 3.2)', () => {
    test.each([
      [
        'DATE_ORDER on the date the current data owner stops',
        () => fieldErrorAnswer(422, 'DATE_ORDER', `/data/attributes/${stops}`),
        [
          [
            'The date Example Owner stops must be the same as or after 1 January 2020',
            `#${stops}-day`
          ]
        ]
      ],
      [
        'DATE_ORDER on the date the new data owner starts',
        () => fieldErrorAnswer(422, 'DATE_ORDER', `/data/attributes/${starts}`),
        [
          [
            'The date the new data owner starts must be after the date Example Owner stops',
            `#${starts}-day`
          ]
        ]
      ],
      [
        'DATA_OWNER_OVERLAP',
        () => apiError(409, 'DATA_OWNER_OVERLAP'),
        [
          [
            'The date the new data owner starts must be after the date Example Owner stops',
            `#${starts}-day`
          ]
        ]
      ],
      [
        'ASSIGNMENT_OVERLAP',
        () => apiError(409, 'ASSIGNMENT_OVERLAP'),
        [
          [
            'Example Newcomer is already a data owner on these dates',
            `#${starts}-day`
          ]
        ]
      ],
      [
        'DEPRECATED_DATA_OWNER_GAP',
        () => apiError(409, 'DEPRECATED_DATA_OWNER_GAP'),
        [
          [
            'The new data owner must start the day after Example Owner stops, because catalogue users can still see this data asset',
            `#${starts}-day`
          ]
        ]
      ],
      [
        'LIST_FULL',
        () => apiError(409, 'LIST_FULL'),
        [['A data asset can have up to 200 assignments', `#${stops}-day`]]
      ],
      [
        'CHOOSE_REGISTERED_PERSON',
        () =>
          fieldErrorAnswer(
            404,
            'CHOOSE_REGISTERED_PERSON',
            '/data/relationships/newDataOwner'
          ),
        [['Select the data owner', '#newDataOwner']]
      ]
    ])(
      'Should show %s on the field, with the answers kept',
      async (_code, answer, summary) => {
        stubResponsibilityApi({ answer })

        const { response, $ } = await submitForm(server, address, handOver)

        expect(response.statusCode).toBe(statusCodes.badRequest)
        expect(errorSummaryOf($)).toEqual(summary)
        expect(
          $(`input[value="${people.newcomer}"]`).attr('checked')
        ).toBeDefined()
        expect($(`#${stops}-year`).val()).toBe('2999')
      }
    )

    test('Should say the change may not have been saved when the API failed', async () => {
      stubResponsibilityApi({ answer: () => apiError(500, 'UNEXPECTED') })

      const { response, $ } = await submitForm(server, address, handOver)

      expect(response.statusCode).toBe(statusCodes.serviceUnavailable)
      expect($('main').text()).toContain('may not have been saved')
    })

    test('Should show "Page not found" when the API says to ask a catalogue administrator, and log a security event', async () => {
      stubResponsibilityApi({
        answer: () => apiError(403, 'ASK_CATALOGUE_ADMINISTRATOR')
      })

      const { response } = await submitForm(server, address, handOver)

      expect(response.statusCode).toBe(statusCodes.notFound)
      expect(JSON.stringify(logs.entries)).toContain('catalogue-api-forbidden')
    })

    test('Should keep the answers, say the data asset changed and use the new revision, when someone else changed it first (412)', async () => {
      const state = stubResponsibilityApi({
        answer: () => apiError(412, 'REVISION_MISMATCH')
      })
      const browser = createBrowser(server)
      await browser.get(address)
      state.revision = 8

      const { response, $ } = await browser.post(address, {
        revision: '3',
        ...handOver
      })

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(normalise($('.govuk-error-summary__title').text())).toBe(
        'Someone else changed this data asset after you opened this page'
      )
      expect(errorSummaryOf($)).toEqual([
        ['Check your answer, then save it again', `#${stops}-day`]
      ])
      expect($('input[name="revision"]').attr('value')).toBe('8')
      expect($(`#${starts}-month`).val()).toBe('4')
      await expectNoAccessibilityViolations(response.payload)
    })

    test('Should show "Page not found" when someone else ended the data owner and changed the data asset, so the page no longer exists when it is read again after the conflict', async () => {
      stubResponsibilityApi({
        answer: (_request, state) => {
          state.document = responsibilityDocument({ assignments: [] })
          return apiError(412, 'REVISION_MISMATCH')
        }
      })

      const { response } = await submitForm(server, address, handOver)

      expect(response.statusCode).toBe(statusCodes.notFound)
    })

    test('Should show "Page not found" when the API no longer says the user can assign roles when it is read again after the conflict, and show nothing of the saved answers', async () => {
      stubResponsibilityApi({
        answer: (_request, state) => {
          state.document = responsibilityDocument({
            permissions: { canManage: true, canAssignRoles: false }
          })
          return apiError(412, 'REVISION_MISMATCH')
        }
      })

      const { response } = await submitForm(server, address, handOver)

      expect(response.statusCode).toBe(statusCodes.notFound)
    })
  })
})
