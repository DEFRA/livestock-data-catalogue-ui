import { statusCodes } from '#/server/common/constants/status-codes.js'
import { clearRecordNamesCache } from '#/server/common/helpers/catalogue-api/record-names.js'
import { clearReferenceDataCache } from '#/server/common/helpers/catalogue-api/reference-data.js'
import { createServer } from '#/server/server.js'
import { captureLogs, normalise } from '#/test-helpers/admin.js'
import { expectNoAccessibilityViolations } from '#/test-helpers/axe.js'
import { createBrowser } from '#/test-helpers/browser.js'
import { backendRequests } from '#/test-helpers/catalogue-api.js'
import { apiError, queryOf } from '#/test-helpers/catalogue-stubs.js'
import {
  fieldErrorAnswer,
  ids,
  listAnswer,
  organisationResource,
  personResource
} from '#/test-helpers/records.js'
import {
  assignmentsPath,
  custodiansPath,
  dateBoxes,
  organisations,
  people,
  responsibilityAddress,
  responsibilityDocument,
  stubResponsibilityApi,
  submitForm
} from '#/test-helpers/responsibility.js'

/**
 * The pages to add a data owner, a data steward and a data custodian
 * (UI-PAGES.md section 5.6, journeys 2 and 3 criterion 9, S17), for catalogue
 * administrators. How every question page saves and fails is in
 * question-pages.test.js.
 */

const takesItOut =
  'Saving a change will take this data asset out of the catalogue until you publish it again.'
const seenAtOnce =
  'Catalogue users will see this change as soon as you save it.'
const notListed =
  'If the person is not listed, they need to be added to the catalogue first.'
const conflictTitle =
  'Someone else changed this data asset after you opened this page'
const checkAgain = 'Check your answer, then save it again'
const personPointer = '/data/relationships/person'
const organisationPointer = '/data/relationships/organisation'
const startedBoxes = dateBoxes('effectiveFromDate', '1', '12', '2026')

const pages = [
  {
    name: 'data owner',
    path: 'data-owner/add',
    heading: 'Add a data owner',
    button: 'Add data owner',
    who: 'Who is the data owner?',
    when: 'When did they become the data owner?',
    selectMessage: 'Select the data owner',
    dateMessage: 'Enter the date they became the data owner',
    choose: people.newcomer,
    field: 'person',
    apiPath: assignmentsPath,
    type: 'dataAssetGovernanceAssignments',
    role: 'DATA_OWNER'
  },
  {
    name: 'data steward',
    path: 'data-steward/add',
    heading: 'Add a data steward',
    button: 'Add data steward',
    who: 'Who is the data steward?',
    when: 'When did they become the data steward?',
    selectMessage: 'Select the data steward',
    dateMessage: 'Enter the date they became the data steward',
    choose: people.newcomer,
    field: 'person',
    apiPath: assignmentsPath,
    type: 'dataAssetGovernanceAssignments',
    role: 'DATA_STEWARD'
  },
  {
    name: 'data custodian',
    path: 'data-custodian/add',
    heading: 'Add a data custodian',
    button: 'Add data custodian',
    who: 'Which organisation is a data custodian?',
    when: 'When did it become a data custodian?',
    selectMessage: 'Select the organisation',
    dateMessage: 'Enter the date it became a data custodian',
    choose: organisations.other,
    field: 'organisation',
    apiPath: custodiansPath,
    type: 'dataAssetCustodians'
  }
]

describe('The pages to add someone responsible (UI-PAGES.md section 5.6)', () => {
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

  function stub(options = {}) {
    return stubResponsibilityApi({
      ...options,
      overrides: {
        'GET /v1/organisations': () =>
          listAnswer(
            [
              organisationResource({ id: ids.agency, name: 'Example Agency' }),
              organisationResource({
                id: organisations.other,
                name: 'Example Former Custodian'
              })
            ],
            { path: '/v1/organisations' }
          ),
        ...options.overrides
      }
    })
  }

  function errorSummaryOf($) {
    return $('.govuk-error-summary__list a')
      .toArray()
      .map((link) => [normalise($(link).text()), $(link).attr('href')])
  }

  const posts = (state) =>
    state.requests.filter(({ method }) => method === 'POST')

  describe.each(pages)('Add a $name', (page) => {
    const address = `${responsibilityAddress}/${page.path}`
    const choice = { [page.field]: page.choose }
    const isPerson = page.field === 'person'

    describe('The page', () => {
      test('Should have its heading, the title as the caption, a back link to the summary, and a button that names the action', async () => {
        stub()

        const { response, $ } = await createBrowser(server).get(address)

        expect(response.statusCode).toBe(statusCodes.ok)
        expect($('title').text()).toContain(
          `${page.heading} – Livestock Data Catalogue`
        )
        expect(normalise($('h1').text())).toBe(page.heading)
        expect(normalise($('.govuk-caption-l').text())).toBe(
          'Example Animal Movements'
        )
        expect($('.govuk-back-link').attr('href')).toBe(responsibilityAddress)
        expect(normalise($('main form button').text())).toBe(page.button)
        expect($('main form').attr('action')).toBe(address)
        expect($('input[name="revision"]').attr('value')).toBe('3')
        expect($('input[name="crumb"]').attr('value')).toBeTruthy()
      })

      test('Should ask who, and from when, with a legend for each, the date in 3 boxes with a hint, and nothing chosen', async () => {
        stub()

        const { $ } = await createBrowser(server).get(address)

        expect(
          $('legend')
            .toArray()
            .map((legend) => normalise($(legend).text()))
        ).toEqual([page.who, page.when])
        expect($('.govuk-radios__input:checked')).toHaveLength(0)
        expect(
          $('.govuk-date-input input')
            .toArray()
            .map((input) => $(input).attr('name'))
        ).toEqual([
          'effectiveFromDate-day',
          'effectiveFromDate-month',
          'effectiveFromDate-year'
        ])
        expect(normalise($('#effectiveFromDate-hint').text())).toBe(
          'For example, 27 3 2024'
        )
      })

      test('Should have no accessibility problem an automated check can find, with and without errors, and after a change someone else made first', async () => {
        const state = stub({
          answer: () => apiError(412, 'REVISION_MISMATCH')
        })
        const browser = createBrowser(server)

        const opened = await browser.get(address)
        const invalid = await browser.post(address, { revision: '3' })
        state.revision = 5
        const conflict = await browser.post(address, {
          revision: '3',
          ...choice,
          ...startedBoxes
        })

        for (const { response } of [opened, invalid, conflict]) {
          await expectNoAccessibilityViolations(response.payload)
        }
        expect(invalid.response.statusCode).toBe(statusCodes.badRequest)
        expect(conflict.response.statusCode).toBe(statusCodes.badRequest)
      })
    })

    describe('What saving will do (UD15)', () => {
      test.each([
        ['PUBLISHED', takesItOut, 'warning'],
        ['DEPRECATED', seenAtOnce, 'inset'],
        ['DRAFT', undefined, undefined]
      ])(
        'Should %s data assets: say what it will do',
        async (state, words, kind) => {
          stub({ document: responsibilityDocument({ state }) })

          const { $ } = await createBrowser(server).get(address)

          const warning = $('.govuk-warning-text')
          const inset = $('.govuk-inset-text')
          expect(
            warning.length > 0 ? normalise(warning.text()) : undefined,
            state
          ).toBe(kind === 'warning' ? `! Warning ${words}` : undefined)
          expect(
            inset.length > 0 ? normalise(inset.text()) : undefined,
            state
          ).toBe(kind === 'inset' ? words : undefined)
        }
      )
    })

    describe('The choices (UD24)', () => {
      if (isPerson) {
        test('Should list every registered person by name, with their organisation and email address as the hint, and the paragraph and link for a person who is not listed', async () => {
          stub()

          const { $ } = await createBrowser(server).get(address)

          const items = $('.govuk-radios__item')
            .toArray()
            .map((item) => [
              normalise($(item).find('label').text()).split(
                ' Example Agency'
              )[0],
              normalise($(item).find('.govuk-hint').text())
            ])
          expect(items).toEqual([
            ['Example Newcomer', 'Example Agency, newcomer@example.gov.uk'],
            [
              'Example Other Steward',
              'Example Agency, other.steward@example.gov.uk'
            ],
            ['Example Owner', 'Example Agency, owner@example.gov.uk'],
            ['Example Steward', 'Example Agency, steward@example.gov.uk']
          ])
          const notice = $('form p.govuk-body')
          expect(normalise(notice.first().text())).toBe(notListed)
          expect(
            $('form p.govuk-body a')
              .toArray()
              .map((link) => [normalise($(link).text()), $(link).attr('href')])
          ).toEqual([['Register a person', '/admin/people/find']])
          // The paragraph comes before the questions
          expect(
            $('form p.govuk-body').first().nextAll('.govuk-form-group').length
          ).toBeGreaterThan(0)
        })

        test('Should ask for every person, 100 to a page, following the links to the end, however many there are', async () => {
          const registered = Array.from({ length: 230 }, (_, index) =>
            personResource({
              id: `00000000-0000-4000-8000-${String(3000 + index).padStart(12, '0')}`,
              name: `Person ${String(index).padStart(3, '0')}`,
              email: `person.${index}@example.gov.uk`
            })
          )
          stub({ registered })

          const { $ } = await createBrowser(server).get(address)

          expect($('input[name="person"]')).toHaveLength(230)
          const reads = backendRequests().filter(
            (request) => new URL(request.url).pathname === '/v1/people'
          )
          expect(reads).toHaveLength(3)
          for (const read of reads) {
            expect(queryOf(read).get('page[size]')).toBe('100')
          }
        })

        test('Should say "Name not available" for a person the directory could not name, and still offer them', async () => {
          stub({
            registered: [
              personResource({ id: people.newcomer, status: 'unavailable' })
            ]
          })

          const { $ } = await createBrowser(server).get(address)

          expect(normalise($('.govuk-radios').text())).toContain(
            'Name not available'
          )
          expect($('input[name="person"]')).toHaveLength(1)
        })
      } else {
        test('Should list every organisation by name, and have no paragraph about registering a person', async () => {
          stub()

          const { $ } = await createBrowser(server).get(address)

          expect(
            $('.govuk-radios__item label')
              .toArray()
              .map((label) => normalise($(label).text()))
          ).toEqual(['Example Agency', 'Example Former Custodian'])
          expect($('form p.govuk-body')).toHaveLength(0)
        })
      }
    })

    describe('Who may use it (UI-PAGES.md section 2)', () => {
      test('Should send someone who is not signed in to sign in', async () => {
        stub()

        const { response } = await createBrowser(server, null).get(address)

        expect(response.statusCode).toBe(statusCodes.found)
        expect(response.headers.location).toContain('/auth/sign-in')
      })

      test.each([
        ['a catalogue user', ['CatalogueUser'], undefined],
        [
          'a data steward, who is told to ask a catalogue administrator',
          ['DataSteward'],
          {
            canManage: true,
            canAssignRoles: false
          }
        ],
        [
          'an administrator the API says cannot assign roles on this data asset',
          ['Administrator'],
          {
            canManage: true,
            canAssignRoles: false
          }
        ]
      ])(
        'Should show "Page not found" to %s, on GET and POST, and send nothing to the API',
        async (_who, roles, permissions) => {
          const state = stub({
            roles,
            document: responsibilityDocument(
              permissions ? { permissions } : undefined
            )
          })
          const browser = createBrowser(server)

          const get = await browser.get(address)
          const post = await browser.post(address, {
            revision: '3',
            ...choice,
            ...startedBoxes
          })

          expect(get.response.statusCode).toBe(statusCodes.notFound)
          expect(post.response.statusCode).toBe(statusCodes.notFound)
          expect(posts(state)).toHaveLength(0)
          // What the page offers is read only for someone who may use it
          const paths = backendRequests().map(
            (request) => new URL(request.url).pathname
          )
          expect(paths).not.toContain('/v1/people')
          expect(paths).not.toContain('/v1/organisations')
        }
      )

      test('Should show "Page not found" for a retired data asset', async () => {
        stub({ document: responsibilityDocument({ state: 'RETIRED' }) })

        const { response } = await createBrowser(server).get(address)

        expect(response.statusCode).toBe(statusCodes.notFound)
      })

      test('Should say a data asset retired meanwhile cannot be changed, as a page that explains it', async () => {
        const state = stub()
        const browser = createBrowser(server)
        await browser.get(address)
        state.document = responsibilityDocument({
          state: 'RETIRED',
          permissions: { canManage: true, canAssignRoles: false }
        })

        const { response, $ } = await browser.post(address, {
          revision: '3',
          ...choice,
          ...startedBoxes
        })

        expect(response.statusCode).toBe(statusCodes.conflict)
        expect(normalise($('h1').text())).toBe(
          'You cannot change Example Animal Movements'
        )
        expect(posts(state)).toHaveLength(0)
      })

      test('Should refuse a form with no CSRF token, or with a field it does not have', async () => {
        const state = stub()
        const browser = createBrowser(server)
        await browser.get(address)

        const noToken = await browser.post(
          address,
          { revision: '3', ...choice, ...startedBoxes },
          { crumb: null }
        )
        const changed = await browser.post(address, {
          revision: '3',
          ...choice,
          ...startedBoxes,
          unexpected: 'x'
        })

        expect(noToken.response.statusCode).toBe(statusCodes.forbidden)
        expect(changed.response.statusCode).toBe(statusCodes.badRequest)
        expect(posts(state)).toHaveLength(0)
      })
    })

    describe('Saving', () => {
      test('Should add it with the revision the page was opened at, and go back to the summary', async () => {
        const state = stub()

        const { response } = await submitForm(server, address, {
          ...choice,
          ...startedBoxes
        })

        expect(response.statusCode).toBe(statusCodes.seeOther)
        expect(response.headers.location).toBe(responsibilityAddress)
        const [post] = posts(state)
        expect(post.path).toBe(page.apiPath)
        expect(post.ifMatch).toBe('"3"')
        expect(post.document.data.type).toBe(page.type)
        expect(post.document.data.attributes).toEqual({
          effectiveFromDate: '2026-12-01'
        })
        expect(post.document.data.relationships[page.field]).toEqual({
          data: {
            type: isPerson ? 'people' : 'organisations',
            id: page.choose
          }
        })
        if (isPerson) {
          expect(post.document.data.relationships.governanceRole).toEqual({
            data: { type: 'dataAssetGovernanceRoles', id: page.role }
          })
        }
        expect(post.document.data).not.toHaveProperty('id')
      })

      test('Should log that it was added, with identifiers only: the record type and ID and the data asset, never a name, an email address or a date', async () => {
        stub()
        logs.clear()

        await submitForm(server, address, { ...choice, ...startedBoxes })

        const saved = logs.entries.filter(
          ({ args }) => args[0]?.event?.type?.[0] === 'change'
        )
        expect(saved).toHaveLength(1)
        expect(saved[0].args[0].event.action).toBe(
          `${page.path.split('/')[0]}-added`
        )
        expect(saved[0].args[0].record).toEqual({
          type: page.type,
          id: '00000000-0000-4000-8000-000000001999',
          dataAsset: 'DA11115'
        })
        expect(JSON.stringify(saved[0].args)).not.toMatch(
          /Example|@example|2026/
        )
      })

      test('Should log nothing when the API refuses it', async () => {
        stub({ answer: () => apiError(409, 'LIST_FULL') })
        logs.clear()

        await submitForm(server, address, { ...choice, ...startedBoxes })

        expect(
          logs.entries.filter(
            ({ args }) => args[0]?.event?.type?.[0] === 'change'
          )
        ).toHaveLength(0)
      })

      test('Should accept a month typed as a name', async () => {
        const state = stub()

        await submitForm(server, address, {
          ...choice,
          ...dateBoxes('effectiveFromDate', '1', 'December', '2026')
        })

        expect(posts(state)[0].document.data.attributes.effectiveFromDate).toBe(
          '2026-12-01'
        )
      })

      test('Should show the "draft again" banner on the summary, once, when the API says the change sent the data asset back to draft', async () => {
        stub({
          document: responsibilityDocument({ state: 'PUBLISHED' }),
          returnedToDraft: true
        })

        const { response, browser } = await submitForm(server, address, {
          ...choice,
          ...startedBoxes
        })
        const next = await browser.get(response.headers.location)
        const again = await browser.get(response.headers.location)

        expect(
          normalise(next.$('.govuk-notification-banner').text())
        ).toContain(
          'Example Animal Movements is a draft again. Catalogue users cannot see it until you publish it again.'
        )
        expect(again.$('.govuk-notification-banner')).toHaveLength(0)
      })

      test('Should show no banner when the data asset stayed as it was', async () => {
        stub({ document: responsibilityDocument({ state: 'DEPRECATED' }) })

        const { response, browser } = await submitForm(server, address, {
          ...choice,
          ...startedBoxes
        })
        const next = await browser.get(response.headers.location)

        expect(next.$('.govuk-notification-banner')).toHaveLength(0)
      })
    })

    describe('Errors the UI finds (UI-PAGES.md section 1)', () => {
      test('Should refuse a blank form with both messages, linked from the summary, with the title "Error: " first and nothing sent', async () => {
        const state = stub()

        const { response, $ } = await submitForm(server, address, {})

        expect(response.statusCode).toBe(statusCodes.badRequest)
        expect($('title').text()).toContain(`Error: ${page.heading}`)
        expect(errorSummaryOf($)).toEqual([
          [page.selectMessage, `#${page.field}`],
          [page.dateMessage, '#effectiveFromDate-day']
        ])
        expect(posts(state)).toHaveLength(0)
      })

      test('Should refuse a choice that was not offered, with the same message', async () => {
        const state = stub()

        const { $ } = await submitForm(server, address, {
          [page.field]: '00000000-0000-4000-8000-0000000000ff',
          ...startedBoxes
        })

        expect(errorSummaryOf($)).toEqual([
          [page.selectMessage, `#${page.field}`]
        ])
        expect(posts(state)).toHaveLength(0)
      })

      test.each([
        [
          'a date that is not real',
          dateBoxes('effectiveFromDate', '31', '4', '2026'),
          'must be a real date'
        ],
        [
          'a date with a missing year',
          dateBoxes('effectiveFromDate', '1', '12', ''),
          'must include a year'
        ]
      ])(
        'Should refuse %s, and mark the box at fault, keeping what was typed',
        async (_name, boxes, words) => {
          stub()

          const { $ } = await submitForm(server, address, {
            ...choice,
            ...boxes
          })

          expect(errorSummaryOf($)[0][0]).toContain(words)
          expect($('#effectiveFromDate-day').val()).toBe(
            boxes['effectiveFromDate-day']
          )
          expect(
            $(`input[value="${page.choose}"]`).attr('checked')
          ).toBeDefined()
        }
      )
    })

    describe('Errors the API gives (UI-PAGES.md section 3.2)', () => {
      test('Should show LIST_FULL on the first field, with the limit', async () => {
        stub({ answer: () => apiError(409, 'LIST_FULL') })

        const { response, $ } = await submitForm(server, address, {
          ...choice,
          ...startedBoxes
        })

        expect(response.statusCode).toBe(statusCodes.badRequest)
        expect(errorSummaryOf($)).toEqual([
          [
            isPerson
              ? 'A data asset can have up to 200 assignments'
              : 'A data asset can have up to 50 data custodians',
            `#${page.field}`
          ]
        ])
        expect($(`input[value="${page.choose}"]`).attr('checked')).toBeDefined()
      })

      test.each([
        ['UNKNOWN_CODE', 404],
        [isPerson ? 'CHOOSE_REGISTERED_PERSON' : 'UNKNOWN_ORGANISATION', 404],
        [
          isPerson ? 'ROLE_MUST_BE_PERSON' : 'CUSTODIAN_MUST_BE_ORGANISATION',
          422
        ]
      ])('Should show %s on the choice', async (code, status) => {
        stub({
          answer: () =>
            fieldErrorAnswer(
              status,
              code,
              isPerson ? personPointer : organisationPointer
            )
        })

        const { response, $ } = await submitForm(server, address, {
          ...choice,
          ...startedBoxes
        })

        expect(response.statusCode).toBe(statusCodes.badRequest)
        expect(errorSummaryOf($)).toEqual([
          [page.selectMessage, `#${page.field}`]
        ])
      })

      test('Should say the change may not have been saved when the API failed, and send the user back to check', async () => {
        stub({ answer: () => apiError(500, 'UNEXPECTED') })

        const { response, $ } = await submitForm(server, address, {
          ...choice,
          ...startedBoxes
        })

        expect(response.statusCode).toBe(statusCodes.serviceUnavailable)
        expect($('main').text()).toContain('may not have been saved')
      })

      test('Should show "Page not found" when the API says to ask a catalogue administrator, and log a security event', async () => {
        stub({ answer: () => apiError(403, 'ASK_CATALOGUE_ADMINISTRATOR') })

        const { response, $ } = await submitForm(server, address, {
          ...choice,
          ...startedBoxes
        })

        expect(response.statusCode).toBe(statusCodes.notFound)
        expect(normalise($('h1').text())).toBe('Page not found')
        expect(JSON.stringify(logs.entries)).toContain(
          'catalogue-api-forbidden'
        )
      })

      test('Should show the problem page for a code the page does not know, and log it', async () => {
        stub({ answer: () => apiError(409, 'ID_MISMATCH') })

        const { response } = await submitForm(server, address, {
          ...choice,
          ...startedBoxes
        })

        expect(response.statusCode).toBe(statusCodes.internalServerError)
      })

      test('Should keep the answers, say the data asset changed and use the new revision, when someone else changed it first (412)', async () => {
        const state = stub({ answer: () => apiError(412, 'REVISION_MISMATCH') })
        const browser = createBrowser(server)
        await browser.get(address)
        state.revision = 6

        const { response, $ } = await browser.post(address, {
          revision: '3',
          ...choice,
          ...startedBoxes
        })

        expect(response.statusCode).toBe(statusCodes.badRequest)
        expect(normalise($('.govuk-error-summary__title').text())).toBe(
          conflictTitle
        )
        expect(errorSummaryOf($)).toEqual([[checkAgain, `#${page.field}`]])
        expect($('input[name="revision"]').attr('value')).toBe('6')
        expect($(`input[value="${page.choose}"]`).attr('checked')).toBeDefined()
        expect($('#effectiveFromDate-day').val()).toBe('1')
      })
    })
  })

  describe('Add a data owner or a data steward: the refusals that name who', () => {
    test('Should say a data owner has to be ended first when the API says the periods overlap', async () => {
      stub({ answer: () => apiError(409, 'DATA_OWNER_OVERLAP') })

      const { response, $ } = await submitForm(
        server,
        `${responsibilityAddress}/data-owner/add`,
        { person: people.newcomer, ...startedBoxes }
      )

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(errorSummaryOf($)).toEqual([
        [
          "End the current data owner's assignment before you add a new data owner",
          '#person'
        ]
      ])
    })

    test.each([
      ['data-owner', 'data owner'],
      ['data-steward', 'data steward']
    ])(
      'Should name the person and the role when they already have it on these dates (%s)',
      async (slug, role) => {
        stub({ answer: () => apiError(409, 'ASSIGNMENT_OVERLAP') })

        const { $ } = await submitForm(
          server,
          `${responsibilityAddress}/${slug}/add`,
          { person: people.newcomer, ...startedBoxes }
        )

        expect(errorSummaryOf($)).toEqual([
          [`Example Newcomer is already a ${role} on these dates`, '#person']
        ])
      }
    )

    test('Should show the problem page when the API talks of a data owner overlapping on the page for a data steward, which cannot happen', async () => {
      stub({ answer: () => apiError(409, 'DATA_OWNER_OVERLAP') })

      const { response } = await submitForm(
        server,
        `${responsibilityAddress}/data-steward/add`,
        { person: people.newcomer, ...startedBoxes }
      )

      expect(response.statusCode).toBe(statusCodes.internalServerError)
    })
  })

  describe('Add a data custodian: the refusals', () => {
    test('Should say the organisation is already a data custodian from that date', async () => {
      stub({ answer: () => apiError(409, 'CUSTODIAN_ALREADY_FROM_DATE') })

      const { $ } = await submitForm(
        server,
        `${responsibilityAddress}/data-custodian/add`,
        { organisation: organisations.other, ...startedBoxes }
      )

      expect(errorSummaryOf($)).toEqual([
        [
          'This organisation is already a data custodian from that date',
          '#organisation'
        ]
      ])
    })
  })
})
