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
  assignmentsPath,
  custodian,
  custodiansPath,
  dateBoxes,
  organisations,
  people,
  records,
  responsibilityAddress,
  responsibilityDocument,
  stubResponsibilityApi,
  submitForm
} from '#/test-helpers/responsibility.js'

/**
 * The pages to end an assignment or a custodianship, and to withdraw one that
 * was added by mistake (UI-PAGES.md section 5.6, BQ13, journeys 2 and 3
 * criterion 18), for catalogue administrators. The designer's review asks for
 * buttons that name the action ("Withdraw data owner"), and the pages to be
 * made for the person or organisation in the address.
 */

const takesItOut =
  'Saving a change will take this data asset out of the catalogue until you publish it again.'
const seenAtOnce =
  'Catalogue users will see this change as soon as you save it.'
const withdrawHint =
  'Only withdraw an assignment that was added by mistake – it will be listed as withdrawn'
const missingId = '00000000-0000-4000-8000-0000000000ff'

const items = [
  {
    name: 'a data steward',
    segment: 'assignments',
    id: records.stewardAssignment,
    who: 'Example Steward',
    role: 'data steward',
    apiPath: `${assignmentsPath}/${records.stewardAssignment}`,
    type: 'dataAssetGovernanceAssignments'
  },
  {
    name: 'a data owner',
    segment: 'assignments',
    id: records.ownerAssignment,
    who: 'Example Owner',
    role: 'data owner',
    apiPath: `${assignmentsPath}/${records.ownerAssignment}`,
    type: 'dataAssetGovernanceAssignments'
  },
  {
    name: 'a data custodian',
    segment: 'custodians',
    id: records.custodian,
    who: 'Example Custodian Agency',
    role: 'data custodian',
    apiPath: `${custodiansPath}/${records.custodian}`,
    type: 'dataAssetCustodians'
  }
]

describe('Ending and withdrawing who is responsible (UI-PAGES.md section 5.6)', () => {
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

  const addressOf = (item, action, id = item.id) =>
    `${responsibilityAddress}/${item.segment}/${id}/${action}`

  describe.each(items)('End $name', (item) => {
    const address = addressOf(item, 'end')
    const heading = `When does ${item.who} stop being a ${item.role}?`
    const endBoxes = dateBoxes('effectiveToDate', '31', '3', '2999')

    describe('The page', () => {
      test('Should ask when they stop as the heading, naming them and their role, with the title as the caption, a back link to the summary, and a button that names the action', async () => {
        stubResponsibilityApi()

        const { response, $ } = await createBrowser(server).get(address)

        expect(response.statusCode).toBe(statusCodes.ok)
        expect($('title').text()).toContain(
          `${heading} – Livestock Data Catalogue`
        )
        expect(normalise($('h1').text())).toBe(heading)
        expect($('h1 legend, legend h1')).toHaveLength(1)
        expect(normalise($('.govuk-caption-l').text())).toBe(
          'Example Animal Movements'
        )
        expect($('.govuk-back-link').attr('href')).toBe(responsibilityAddress)
        expect(normalise($('main form button').text())).toBe(`End ${item.role}`)
        expect($('main form').attr('action')).toBe(address)
        expect($('input[name="revision"]').attr('value')).toBe('3')
        expect(normalise($('#effectiveToDate-hint').text())).toBe(
          'For example, 27 3 2024'
        )
        expect($('.govuk-date-input input')).toHaveLength(3)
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

    describe('A page for something that is not there', () => {
      test.each([
        ['an ID that is not in the data asset', missingId],
        ['an ID that is not a UUID', 'not-a-uuid']
      ])(
        'Should show "Page not found", on GET and POST, for %s',
        async (_name, id) => {
          const state = stubResponsibilityApi()
          const browser = createBrowser(server)

          const get = await browser.get(addressOf(item, 'end', id))
          const post = await browser.post(addressOf(item, 'end', id), {
            revision: '3',
            ...endBoxes
          })

          expect(get.response.statusCode).toBe(statusCodes.notFound)
          expect(post.response.statusCode).toBe(statusCodes.notFound)
          expect(state.requests).toHaveLength(0)
        }
      )

      test.each([
        ['one that has ended', { to: '2020-02-01' }],
        ['one that was withdrawn', { isWithdrawn: true }]
      ])('Should show "Page not found" for %s', async (_name, change) => {
        const isCustodian = item.segment === 'custodians'
        const record = isCustodian
          ? custodian({
              id: item.id,
              organisation: organisations.custodian,
              ...change
            })
          : assignment({
              id: item.id,
              person: people.owner,
              role: 'DATA_OWNER',
              ...change
            })
        stubResponsibilityApi({
          document: responsibilityDocument({
            assignments: isCustodian ? [] : [record],
            custodians: isCustodian ? [record] : []
          })
        })

        const { response } = await createBrowser(server).get(address)

        expect(response.statusCode).toBe(statusCodes.notFound)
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
        'Should show "Page not found" to %s, on GET and POST, and send nothing to the API',
        async (_who, roles, permissions) => {
          const state = stubResponsibilityApi({
            roles,
            document: responsibilityDocument(
              permissions ? { permissions } : undefined
            )
          })
          const browser = createBrowser(server)

          const get = await browser.get(address)
          const post = await browser.post(address, {
            revision: '3',
            ...endBoxes
          })

          expect(get.response.statusCode).toBe(statusCodes.notFound)
          expect(post.response.statusCode).toBe(statusCodes.notFound)
          expect(state.requests).toHaveLength(0)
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
          ...endBoxes
        })

        expect(retired.response.statusCode).toBe(statusCodes.notFound)
        expect(response.statusCode).toBe(statusCodes.conflict)
        expect(normalise($('h1').text())).toBe(
          'You cannot change Example Animal Movements'
        )
        expect(state.requests).toHaveLength(0)
      })

      test('Should refuse a form with no CSRF token, or with a field it does not have', async () => {
        const state = stubResponsibilityApi()
        const browser = createBrowser(server)
        await browser.get(address)

        const noToken = await browser.post(
          address,
          { revision: '3', ...endBoxes },
          { crumb: null }
        )
        const changed = await browser.post(address, {
          revision: '3',
          ...endBoxes,
          unexpected: 'x'
        })

        expect(noToken.response.statusCode).toBe(statusCodes.forbidden)
        expect(changed.response.statusCode).toBe(statusCodes.badRequest)
        expect(state.requests).toHaveLength(0)
      })
    })

    describe('Saving (criterion 18)', () => {
      test('Should log that it was ended, with identifiers only, never a name or a date', async () => {
        stubResponsibilityApi()
        logs.clear()

        await submitForm(server, address, endBoxes)

        const saved = logs.entries.filter(
          ({ args }) => args[0]?.event?.type?.[0] === 'change'
        )
        expect(saved).toHaveLength(1)
        expect(saved[0].args[0].event.action).toBe(
          item.segment === 'custodians' ? 'custodian-ended' : 'assignment-ended'
        )
        expect(saved[0].args[0].record).toEqual({
          type: item.type,
          id: item.id,
          dataAsset: 'DA11115'
        })
        expect(JSON.stringify(saved[0].args)).not.toMatch(
          /Example|@example|2999/
        )
      })

      test('Should set the end date of that record with the revision the page was opened at, then go back to the summary', async () => {
        const state = stubResponsibilityApi()

        const { response } = await submitForm(server, address, endBoxes)

        expect(response.statusCode).toBe(statusCodes.seeOther)
        expect(response.headers.location).toBe(responsibilityAddress)
        const [patch] = state.requests
        expect(patch.method).toBe('PATCH')
        expect(patch.path).toBe(item.apiPath)
        expect(patch.ifMatch).toBe('"3"')
        expect(patch.document).toEqual({
          data: {
            type: item.type,
            id: item.id,
            attributes: { effectiveToDate: '2999-03-31' }
          }
        })
      })

      test('Should show the "draft again" banner on the summary, once, when the API says the change sent the data asset back to draft', async () => {
        stubResponsibilityApi({
          document: responsibilityDocument({ state: 'PUBLISHED' }),
          returnedToDraft: true
        })

        const { response, browser } = await submitForm(
          server,
          address,
          endBoxes
        )
        const next = await browser.get(response.headers.location)
        const again = await browser.get(response.headers.location)

        expect(
          normalise(next.$('.govuk-notification-banner').text())
        ).toContain('is a draft again')
        expect(again.$('.govuk-notification-banner')).toHaveLength(0)
      })
    })

    describe('Errors (UI-PAGES.md sections 1 and 3.2)', () => {
      test.each([
        ['no date', {}, 'Enter the end date'],
        [
          'a date that is not real',
          dateBoxes('effectiveToDate', '31', '4', '2026'),
          'The end date must be a real date'
        ],
        [
          'a date with no month',
          dateBoxes('effectiveToDate', '1', '', '2026'),
          'The end date must include a month'
        ]
      ])(
        'Should refuse %s, with nothing sent, and the title "Error: " first',
        async (_name, boxes, message) => {
          const state = stubResponsibilityApi()

          const { response, $ } = await submitForm(server, address, boxes)

          expect(response.statusCode).toBe(statusCodes.badRequest)
          expect($('title').text()).toContain(`Error: ${heading}`)
          expect(errorSummaryOf($)[0][0]).toBe(message)
          expect(state.requests).toHaveLength(0)
        }
      )

      test('Should show DATE_ORDER with the date the record started, and keep the date', async () => {
        stubResponsibilityApi({
          answer: () =>
            fieldErrorAnswer(
              422,
              'DATE_ORDER',
              '/data/attributes/effectiveToDate'
            )
        })

        const { response, $ } = await submitForm(server, address, endBoxes)

        expect(response.statusCode).toBe(statusCodes.badRequest)
        expect(errorSummaryOf($)).toEqual([
          [
            'The end date must be the same as or after 1 January 2020',
            '#effectiveToDate-day'
          ]
        ])
        expect($('#effectiveToDate-year').val()).toBe('2999')
      })

      test('Should say the change may not have been saved when the API failed', async () => {
        stubResponsibilityApi({ answer: () => apiError(500, 'UNEXPECTED') })

        const { response, $ } = await submitForm(server, address, endBoxes)

        expect(response.statusCode).toBe(statusCodes.serviceUnavailable)
        expect($('main').text()).toContain('may not have been saved')
      })

      test('Should show "Page not found" when the API says to ask a catalogue administrator, and log a security event', async () => {
        stubResponsibilityApi({
          answer: () => apiError(403, 'ASK_CATALOGUE_ADMINISTRATOR')
        })

        const { response } = await submitForm(server, address, endBoxes)

        expect(response.statusCode).toBe(statusCodes.notFound)
        expect(JSON.stringify(logs.entries)).toContain(
          'catalogue-api-forbidden'
        )
      })

      test('Should keep the date, say the data asset changed and use the new revision, when someone else changed it first (412)', async () => {
        const state = stubResponsibilityApi({
          answer: () => apiError(412, 'REVISION_MISMATCH')
        })
        const browser = createBrowser(server)
        await browser.get(address)
        state.revision = 9

        const { response, $ } = await browser.post(address, {
          revision: '3',
          ...endBoxes
        })

        expect(response.statusCode).toBe(statusCodes.badRequest)
        expect(normalise($('.govuk-error-summary__title').text())).toBe(
          'Someone else changed this data asset after you opened this page'
        )
        expect(errorSummaryOf($)).toEqual([
          ['Check your answer, then save it again', '#effectiveToDate-day']
        ])
        expect($('input[name="revision"]').attr('value')).toBe('9')
        expect($('#effectiveToDate-year').val()).toBe('2999')
        await expectNoAccessibilityViolations(response.payload)
      })

      test('Should show "Page not found" when the record is gone from the data asset when it is read again after a conflict', async () => {
        stubResponsibilityApi({
          answer: (_request, state) => {
            state.document = responsibilityDocument({
              assignments: [],
              custodians: []
            })
            return apiError(412, 'REVISION_MISMATCH')
          }
        })

        const { response } = await submitForm(server, address, endBoxes)

        expect(response.statusCode).toBe(statusCodes.notFound)
      })
    })
  })

  describe('End someone on a deprecated data asset (BQ26): the 3 refusals', () => {
    const owner = items[1]
    const steward = items[0]

    test.each([
      [
        'DEPRECATED_NEEDS_DATA_OWNER',
        owner,
        'Catalogue users can still see this data asset, so it must have a data owner. To change who it is, use “Change the data owner”'
      ],
      [
        'DEPRECATED_NEEDS_DATA_STEWARD',
        steward,
        'Catalogue users can still see this data asset, so it must have a data steward. Add another data steward before you end this one'
      ],
      [
        'DEPRECATED_DATA_OWNER_GAP',
        owner,
        'The new data owner must start the day after Example Owner stops, because catalogue users can still see this data asset'
      ]
    ])(
      'Should show %s on the date, as a message on the page, not a page of its own',
      async (code, item, message) => {
        stubResponsibilityApi({
          document: responsibilityDocument({ state: 'DEPRECATED' }),
          answer: () => apiError(409, code)
        })

        const { response, $ } = await submitForm(
          server,
          addressOf(item, 'end'),
          dateBoxes('effectiveToDate', '31', '3', '2999')
        )

        expect(response.statusCode).toBe(statusCodes.badRequest)
        expect(errorSummaryOf($)).toEqual([[message, '#effectiveToDate-day']])
        expect($('#effectiveToDate-year').val()).toBe('2999')
      }
    )

    test.each([
      ['DEPRECATED_NEEDS_DATA_OWNER', owner],
      ['DEPRECATED_NEEDS_DATA_STEWARD', steward]
    ])('Should show %s when withdrawing too', async (code, item) => {
      stubResponsibilityApi({
        document: responsibilityDocument({ state: 'DEPRECATED' }),
        answer: () => apiError(409, code)
      })

      const { response, $ } = await submitForm(
        server,
        addressOf(item, 'withdraw'),
        { withdrawnFlag: 'yes' }
      )

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(errorSummaryOf($)).toHaveLength(1)
      expect(errorSummaryOf($)[0][1]).toBe('#withdrawnFlag')
    })

    test('Should show no refusal of its own for a data custodian, which a deprecated data asset can lose', async () => {
      stubResponsibilityApi({
        document: responsibilityDocument({ state: 'DEPRECATED' }),
        answer: () => apiError(409, 'DEPRECATED_NEEDS_DATA_OWNER')
      })

      const { response } = await submitForm(
        server,
        addressOf(items[2], 'end'),
        dateBoxes('effectiveToDate', '31', '3', '2999')
      )

      expect(response.statusCode).toBe(statusCodes.internalServerError)
    })
  })

  describe.each(items)('Withdraw $name (BQ13)', (item) => {
    const address = addressOf(item, 'withdraw')
    const heading = `Are you sure you want to withdraw ${item.who} as a ${item.role}?`

    describe('The page', () => {
      test('Should ask the question as the heading, with inline Yes and No radios, nothing chosen, the hint, and a button that names the action', async () => {
        stubResponsibilityApi()

        const { response, $ } = await createBrowser(server).get(address)

        expect(response.statusCode).toBe(statusCodes.ok)
        expect($('title').text()).toContain(
          `${heading} – Livestock Data Catalogue`
        )
        expect(normalise($('h1').text())).toBe(heading)
        expect($('h1 legend, legend h1')).toHaveLength(1)
        expect($('.govuk-radios--inline')).toHaveLength(1)
        expect(
          $('.govuk-radios__item label')
            .toArray()
            .map((label) => normalise($(label).text()))
        ).toEqual(['Yes', 'No'])
        expect($('.govuk-radios__input:checked')).toHaveLength(0)
        expect(normalise($('#withdrawnFlag-hint').text())).toBe(withdrawHint)
        expect(normalise($('main form button').text())).toBe(
          `Withdraw ${item.role}`
        )
        expect($('.govuk-back-link').attr('href')).toBe(responsibilityAddress)
        expect(normalise($('.govuk-caption-l').text())).toBe(
          'Example Animal Movements'
        )
      })

      test('Should say what saving will do on a published data asset', async () => {
        stubResponsibilityApi({
          document: responsibilityDocument({ state: 'PUBLISHED' })
        })

        const { $ } = await createBrowser(server).get(address)

        expect(normalise($('.govuk-warning-text').text())).toContain(takesItOut)
      })

      test('Should have no accessibility problem an automated check can find, with and without errors', async () => {
        stubResponsibilityApi()
        const browser = createBrowser(server)

        const page = await browser.get(address)
        const error = await browser.post(address, { revision: '3' })

        await expectNoAccessibilityViolations(page.response.payload)
        await expectNoAccessibilityViolations(error.response.payload)
      })
    })

    describe('Who may use it, and a page for something that is not there', () => {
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
          const post = await browser.post(address, {
            revision: '3',
            withdrawnFlag: 'yes'
          })

          expect(get.response.statusCode).toBe(statusCodes.notFound)
          expect(post.response.statusCode).toBe(statusCodes.notFound)
          expect(state.requests).toHaveLength(0)
        }
      )

      test('Should show "Page not found" for an ID that is not in the data asset, and for a retired data asset', async () => {
        stubResponsibilityApi()
        const missing = await createBrowser(server).get(
          addressOf(item, 'withdraw', missingId)
        )
        stubResponsibilityApi({
          document: responsibilityDocument({ state: 'RETIRED' })
        })
        const retired = await createBrowser(server).get(address)

        expect(missing.response.statusCode).toBe(statusCodes.notFound)
        expect(retired.response.statusCode).toBe(statusCodes.notFound)
      })

      test('Should say a data asset retired meanwhile cannot be changed, as a page that explains it', async () => {
        const state = stubResponsibilityApi()
        const browser = createBrowser(server)
        await browser.get(address)
        state.document = responsibilityDocument({
          state: 'RETIRED',
          permissions: { canManage: true, canAssignRoles: false }
        })

        const { response, $ } = await browser.post(address, {
          revision: '3',
          withdrawnFlag: 'yes'
        })

        expect(response.statusCode).toBe(statusCodes.conflict)
        expect(normalise($('h1').text())).toBe(
          'You cannot change Example Animal Movements'
        )
        expect(state.requests).toHaveLength(0)
      })

      test('Should refuse a form with no CSRF token', async () => {
        const state = stubResponsibilityApi()
        const browser = createBrowser(server)
        await browser.get(address)

        const { response } = await browser.post(
          address,
          { revision: '3', withdrawnFlag: 'yes' },
          { crumb: null }
        )

        expect(response.statusCode).toBe(statusCodes.forbidden)
        expect(state.requests).toHaveLength(0)
      })
    })

    describe('Answering', () => {
      test('Should withdraw that record when the answer is Yes, with the revision the page was opened at, then go back to the summary', async () => {
        const state = stubResponsibilityApi()

        const { response } = await submitForm(server, address, {
          withdrawnFlag: 'yes'
        })

        expect(response.statusCode).toBe(statusCodes.seeOther)
        expect(response.headers.location).toBe(responsibilityAddress)
        const [patch] = state.requests
        expect(patch.method).toBe('PATCH')
        expect(patch.path).toBe(item.apiPath)
        expect(patch.ifMatch).toBe('"3"')
        expect(patch.document).toEqual({
          data: {
            type: item.type,
            id: item.id,
            attributes: { withdrawnFlag: true }
          }
        })
      })

      test('Should log that it was withdrawn when the answer is Yes, with identifiers only, and log nothing when it is No', async () => {
        stubResponsibilityApi()
        logs.clear()
        await submitForm(server, address, { withdrawnFlag: 'no' })
        const savedWhenNo = logs.entries.filter(
          ({ args }) => args[0]?.event?.type?.[0] === 'change'
        )
        logs.clear()

        await submitForm(server, address, { withdrawnFlag: 'yes' })

        const saved = logs.entries.filter(
          ({ args }) => args[0]?.event?.type?.[0] === 'change'
        )
        expect(savedWhenNo).toHaveLength(0)
        expect(saved).toHaveLength(1)
        expect(saved[0].args[0].event.action).toBe(
          item.segment === 'custodians'
            ? 'custodian-withdrawn'
            : 'assignment-withdrawn'
        )
        expect(saved[0].args[0].record).toEqual({
          type: item.type,
          id: item.id,
          dataAsset: 'DA11115'
        })
        expect(JSON.stringify(saved[0].args)).not.toMatch(/Example|@example/)
      })

      test('Should change nothing, and send nothing to the API, when the answer is No', async () => {
        const state = stubResponsibilityApi()

        const { response } = await submitForm(server, address, {
          withdrawnFlag: 'no'
        })

        expect(response.statusCode).toBe(statusCodes.seeOther)
        expect(response.headers.location).toBe(responsibilityAddress)
        expect(state.requests).toHaveLength(0)
      })

      test.each([
        ['no answer', {}],
        ['an answer that is not Yes or No', { withdrawnFlag: 'maybe' }],
        ['a blank answer', { withdrawnFlag: '' }]
      ])(
        'Should refuse %s, with a message that names who, and nothing sent',
        async (_name, fields) => {
          const state = stubResponsibilityApi()

          const { response, $ } = await submitForm(server, address, fields)

          expect(response.statusCode).toBe(statusCodes.badRequest)
          expect($('title').text()).toContain(`Error: ${heading}`)
          expect(errorSummaryOf($)).toEqual([
            [`Select yes if you want to withdraw ${item.who}`, '#withdrawnFlag']
          ])
          expect(state.requests).toHaveLength(0)
        }
      )

      test('Should show the "draft again" banner on the summary, once, when the API says the change sent the data asset back to draft', async () => {
        stubResponsibilityApi({
          document: responsibilityDocument({ state: 'PUBLISHED' }),
          returnedToDraft: true
        })

        const { response, browser } = await submitForm(server, address, {
          withdrawnFlag: 'yes'
        })
        const next = await browser.get(response.headers.location)
        const again = await browser.get(response.headers.location)

        expect(
          normalise(next.$('.govuk-notification-banner').text())
        ).toContain('is a draft again')
        expect(again.$('.govuk-notification-banner')).toHaveLength(0)
      })
    })

    describe('Errors the API gives', () => {
      test('Should say the change may not have been saved when the API failed', async () => {
        stubResponsibilityApi({ answer: () => apiError(500, 'UNEXPECTED') })

        const { response, $ } = await submitForm(server, address, {
          withdrawnFlag: 'yes'
        })

        expect(response.statusCode).toBe(statusCodes.serviceUnavailable)
        expect($('main').text()).toContain('may not have been saved')
      })

      test('Should show "Page not found" when the API says to ask a catalogue administrator, and log a security event', async () => {
        stubResponsibilityApi({
          answer: () => apiError(403, 'ASK_CATALOGUE_ADMINISTRATOR')
        })

        const { response } = await submitForm(server, address, {
          withdrawnFlag: 'yes'
        })

        expect(response.statusCode).toBe(statusCodes.notFound)
        expect(JSON.stringify(logs.entries)).toContain(
          'catalogue-api-forbidden'
        )
      })

      test('Should keep the answer, say the data asset changed and use the new revision, when someone else changed it first (412)', async () => {
        const state = stubResponsibilityApi({
          answer: () => apiError(412, 'REVISION_MISMATCH')
        })
        const browser = createBrowser(server)
        await browser.get(address)
        state.revision = 4

        const { response, $ } = await browser.post(address, {
          revision: '3',
          withdrawnFlag: 'yes'
        })

        expect(response.statusCode).toBe(statusCodes.badRequest)
        expect(normalise($('.govuk-error-summary__title').text())).toBe(
          'Someone else changed this data asset after you opened this page'
        )
        expect(errorSummaryOf($)).toEqual([
          ['Check your answer, then save it again', '#withdrawnFlag']
        ])
        expect($('input[name="revision"]').attr('value')).toBe('4')
        expect($('input[value="yes"]').attr('checked')).toBeDefined()
        await expectNoAccessibilityViolations(response.payload)
      })
    })
  })

  describe('Withdraw one that has not started yet (BQ13)', () => {
    const futureAssignment = '00000000-0000-4000-8000-000000001304'
    const futureCustodian = '00000000-0000-4000-8000-000000001402'

    test.each([
      [
        'an assignment',
        'assignments',
        futureAssignment,
        'dataAssetGovernanceAssignments'
      ],
      ['a custodian', 'custodians', futureCustodian, 'dataAssetCustodians']
    ])(
      'Should let a catalogue administrator withdraw %s that starts in the future',
      async (_name, segment, id, type) => {
        const state = stubResponsibilityApi({
          document: responsibilityDocument({
            custodians: [
              custodian({
                id: futureCustodian,
                organisation: organisations.other,
                from: '2999-01-01'
              })
            ]
          })
        })
        const address = `${responsibilityAddress}/${segment}/${id}/withdraw`

        const { response } = await submitForm(server, address, {
          withdrawnFlag: 'yes'
        })

        expect(response.statusCode).toBe(statusCodes.seeOther)
        expect(state.requests[0].document.data).toEqual({
          type,
          id,
          attributes: { withdrawnFlag: true }
        })
      }
    )
  })
})
