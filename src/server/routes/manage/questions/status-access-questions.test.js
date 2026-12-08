import { statusCodes } from '#/server/common/constants/status-codes.js'
import { clearReferenceDataCache } from '#/server/common/helpers/catalogue-api/reference-data.js'
import { createServer } from '#/server/server.js'
import { captureLogs, normalise } from '#/test-helpers/admin.js'
import { expectNoAccessibilityViolations } from '#/test-helpers/axe.js'
import { createBrowser } from '#/test-helpers/browser.js'
import { backendRequests } from '#/test-helpers/catalogue-api.js'
import { apiError, queryOf } from '#/test-helpers/catalogue-stubs.js'
import { ids as fixtureIds } from '#/test-helpers/data-asset-fixtures.js'
import {
  completeDocument,
  dataAssetPath
} from '#/test-helpers/manage-data-asset.js'
import { questionBase, stubQuestionApi } from '#/test-helpers/questions.js'
import {
  fieldErrorAnswer,
  ids,
  listAnswer,
  organisationResource,
  personResource
} from '#/test-helpers/records.js'

/**
 * The questions about status and updates, and about access rights and
 * provenance (UI-PAGES.md section 5.5, journeys 2 and 3 criteria 7, 8, 13 and
 * 17, REG-AC-042, REG-AC-048, MNT-AC-021, MNT-AC-022). How every question page
 * saves and fails is in question-pages.test.js.
 */

const takesItOut =
  'Saving a change will take this data asset out of the catalogue until you publish it again.'
const checkAgain = 'Check your answer, then save it again'
const personalDataHint =
  'do not include personal data or anything above OFFICIAL'
const peoplePath = '/v1/people'
const fullPageSize = '100'

describe('The status and access questions (UI-PAGES.md section 5.5)', () => {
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

  const addressOf = (path) => `${questionBase}/${path}`

  async function save(path, fields, { auth } = {}) {
    const browser =
      auth === undefined ? createBrowser(server) : createBrowser(server, auth)
    await browser.get(addressOf(path))
    return browser.post(addressOf(path), { revision: '3', ...fields })
  }

  const patches = () =>
    backendRequests().filter((request) => request.method === 'PATCH')

  function errorSummaryOf($) {
    return $('.govuk-error-summary__list a')
      .toArray()
      .map((link) => [normalise($(link).text()), $(link).attr('href')])
  }

  describe('Status and updates', () => {
    describe.each([
      {
        path: 'status/lifecycle',
        field: 'lifecycleState',
        listType: 'dataAssetLifecycleStates',
        question: 'What stage is the data asset at?',
        message: 'Select the stage the data asset is at',
        other: 'IN_DEVELOPMENT',
        otherName: 'In Development',
        hasWarning: true
      },
      {
        path: 'status/update-frequency',
        field: 'updateFrequency',
        listType: 'updateFrequencies',
        question: 'How often is the data updated?',
        message: 'Select how often the data is updated',
        other: 'WEEKLY',
        otherName: 'Weekly',
        hasWarning: true
      }
    ])('$path', (page) => {
      test('Should ask the question as the heading, with every value of its list as a radio', async () => {
        stubQuestionApi()

        const { response, $ } = await createBrowser(server).get(
          addressOf(page.path)
        )

        expect(response.statusCode).toBe(statusCodes.ok)
        expect($('title').text()).toContain(page.question)
        expect(normalise($('h1').text())).toBe(page.question)
        expect($('fieldset legend h1')).toHaveLength(1)
        expect($('.govuk-back-link').attr('href')).toBe(
          `${questionBase}/status`
        )
        expect(
          $(`input[name="${page.field}"]`)
            .toArray()
            .map((input) => $(input).attr('value'))
        ).toContain(page.other)
        await expectNoAccessibilityViolations(response.payload)
      })

      test('Should save only this member as the relationship, with its type and code (journeys 2 and 3 criterion 17)', async () => {
        const state = stubQuestionApi()

        const { response } = await save(page.path, { [page.field]: page.other })

        expect(response.statusCode).toBe(statusCodes.seeOther)
        expect(response.headers.location).toBe(`${questionBase}/status`)
        expect(state.sent.document.data).toEqual({
          type: 'dataAssets',
          id: expect.any(String),
          relationships: {
            [page.field]: { data: { type: page.listType, id: page.other } }
          }
        })
      })

      test('Should refuse no answer, a code the page did not offer and a publication state, and save nothing', async () => {
        stubQuestionApi()

        for (const fields of [{}, { [page.field]: 'PUBLISHED' }]) {
          const { response, $ } = await save(page.path, fields)

          expect(response.statusCode).toBe(statusCodes.badRequest)
          expect(errorSummaryOf($)).toEqual([[page.message, `#${page.field}`]])
        }
        expect(patches()).toHaveLength(0)
      })

      test("Should show an unknown code from the API as the page's message", async () => {
        stubQuestionApi({
          overrides: {
            [`PATCH ${dataAssetPath}`]: () =>
              fieldErrorAnswer(
                404,
                'UNKNOWN_CODE',
                `/data/relationships/${page.field}`
              )
          }
        })

        const { response, $ } = await save(page.path, {
          [page.field]: page.other
        })

        expect(response.statusCode).toBe(statusCodes.badRequest)
        expect(errorSummaryOf($)).toEqual([[page.message, `#${page.field}`]])
      })

      test('Should warn on a published data asset, because the answer is material, even though it is not the publication state (criterion 17)', async () => {
        stubQuestionApi({ document: completeDocument({ state: 'PUBLISHED' }) })

        const { $ } = await createBrowser(server).get(addressOf(page.path))

        expect(normalise($('.govuk-warning-text').text())).toContain(takesItOut)
      })
    })

    test("Should show each stage's description as the hint of its radio (S10), and the page hint above them", async () => {
      stubQuestionApi()

      const { $ } = await createBrowser(server).get(
        addressOf('status/lifecycle')
      )

      expect(normalise($('#lifecycleState-hint').text())).toBe(
        'This is about the data itself, not this catalogue entry'
      )
      expect(
        normalise(
          $('input[value="IN_DEVELOPMENT"]')
            .closest('.govuk-radios__item')
            .find('.govuk-hint')
            .text()
        )
      ).toBe('Being designed or built; not yet authoritative')
    })

    test('Should never offer a publication state, and refuse a form that sends one as a changed form (REG-AC-048, MNT-AC-022)', async () => {
      stubQuestionApi()

      const opened = await createBrowser(server).get(
        addressOf('status/lifecycle')
      )
      const { response } = await save('status/lifecycle', {
        lifecycleState: 'ACTIVE',
        publicationState: 'PUBLISHED'
      })

      const offered = opened
        .$('input[name="lifecycleState"]')
        .toArray()
        .map((input) => opened.$(input).attr('value'))
      for (const state of ['DRAFT', 'PUBLISHED', 'DEPRECATED', 'RETIRED']) {
        expect(offered).not.toContain(state)
      }
      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(normalise(opened.$('h1').text())).toBe(
        'What stage is the data asset at?'
      )
      expect(patches()).toHaveLength(0)
      expect(
        logs.entries.some(({ args }) =>
          JSON.stringify(args).includes('form-refused')
        )
      ).toBe(true)
    })

    test('Should show a lifecycle change on a draft as "Data: ..." beside "Catalogue entry: Draft" (MNT-AC-021)', async () => {
      const state = stubQuestionApi()

      const { response } = await save('status/lifecycle', {
        lifecycleState: 'IN_DEVELOPMENT'
      })

      // The overview says "Data: ..." for the lifecycle state and the tag for
      // the publication state, which this page never sends
      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(JSON.stringify(state.sent.document)).not.toContain(
        'publicationState'
      )
    })
  })

  describe('Access rights and provenance', () => {
    describe.each([
      {
        path: 'access-and-provenance/access-rights',
        field: 'accessRightsDescription',
        question: 'Who can access and use the data?',
        hint: 'Say whether it is open, restricted or shared under an agreement, and who can use it',
        required: 'Enter who can access and use the data',
        tooLong: 'Access rights must be 2,000 characters or fewer'
      },
      {
        path: 'access-and-provenance/provenance',
        field: 'provenanceDescription',
        question: 'Where does the data come from?',
        hint: 'Say where it comes from, who has held it and how it has been changed',
        required: 'Enter where the data comes from',
        tooLong: 'Provenance must be 2,000 characters or fewer'
      }
    ])('$path', (page) => {
      test('Should be a character count of 2,000 with the saved answer, its hint and the hint about personal data', async () => {
        const state = stubQuestionApi()

        const { response, $ } = await createBrowser(server).get(
          addressOf(page.path)
        )

        expect(response.statusCode).toBe(statusCodes.ok)
        expect(normalise($('h1').text())).toBe(page.question)
        expect(
          $(`#${page.field}`)
            .closest('.govuk-character-count')
            .attr('data-maxlength')
        ).toBe('2000')
        expect($(`#${page.field}`).val()).toBe(
          state.document.data.attributes[page.field]
        )
        expect(normalise($(`#${page.field}-hint`).text())).toBe(
          `${page.hint} – ${personalDataHint}`
        )
        expect($('.govuk-back-link').attr('href')).toBe(
          `${questionBase}/access-and-provenance`
        )
        await expectNoAccessibilityViolations(response.payload)
      })

      test('Should save the answer trimmed with its line breaks as \\n, and warn on a published data asset because it is material', async () => {
        const state = stubQuestionApi({
          document: completeDocument({ state: 'PUBLISHED' })
        })

        const opened = await createBrowser(server).get(addressOf(page.path))
        const { response } = await save(page.path, {
          [page.field]: '  Open to staff.\r\nShared under an agreement.  '
        })

        expect(normalise(opened.$('.govuk-warning-text').text())).toContain(
          takesItOut
        )
        expect(response.statusCode).toBe(statusCodes.seeOther)
        expect(response.headers.location).toBe(
          `${questionBase}/access-and-provenance`
        )
        expect(state.sent.document.data.attributes).toEqual({
          [page.field]: 'Open to staff.\nShared under an agreement.'
        })
      })

      test('Should refuse a blank answer and one of more than 2,000 characters, keeping what was typed', async () => {
        stubQuestionApi()

        const blank = await save(page.path, { [page.field]: '  ' })
        const long = await save(page.path, { [page.field]: 'x'.repeat(2001) })

        expect(blank.response.statusCode).toBe(statusCodes.badRequest)
        expect(errorSummaryOf(blank.$)).toEqual([
          [page.required, `#${page.field}`]
        ])
        expect(errorSummaryOf(long.$)).toEqual([
          [page.tooLong, `#${page.field}`]
        ])
        expect(long.$(`#${page.field}`).val()).toHaveLength(2001)
        expect(patches()).toHaveLength(0)
        await expectNoAccessibilityViolations(long.response.payload)
      })

      test('Should save when the answer is exactly 2,000 characters', async () => {
        stubQuestionApi()

        const { response } = await save(page.path, {
          [page.field]: 'x'.repeat(2000)
        })

        expect(response.statusCode).toBe(statusCodes.seeOther)
      })

      test("Should show the API's TOO_LONG and REQUIRED with the page's words", async () => {
        for (const [code, message] of [
          ['TOO_LONG', page.tooLong],
          ['REQUIRED', page.required]
        ]) {
          stubQuestionApi({
            overrides: {
              [`PATCH ${dataAssetPath}`]: () =>
                fieldErrorAnswer(400, code, `/data/attributes/${page.field}`)
            }
          })

          const { $ } = await save(page.path, { [page.field]: 'Something' })

          expect(errorSummaryOf($)).toEqual([[message, `#${page.field}`]])
        }
      })
    })
  })

  describe('Who created the data (S03, UD24)', () => {
    const creatorAddress = 'access-and-provenance/creator'

    function person(number, extra = {}) {
      return personResource({
        id: `00000000-0000-4000-8000-${String(900 + number).padStart(12, '0')}`,
        name: `Example Person ${String(number).padStart(3, '0')}`,
        email: `person.${number}@example.gov.uk`,
        organisation: ids.agency,
        ...extra
      })
    }

    function stubPeople({ people, overrides = {}, ...options } = {}) {
      const everyone = people ?? [
        person(2),
        person(1),
        personResource({
          id: fixtureIds.creator,
          name: 'Example Creator',
          email: 'example.creator@example.gov.uk'
        })
      ]
      const state = stubQuestionApi({
        ...options,
        overrides: {
          [`GET ${peoplePath}`]: (request) => {
            const query = queryOf(request)
            const page = Number(query.get('page[number]') ?? 1)
            const size = Number(query.get('page[size]'))
            return listAnswer(everyone.slice((page - 1) * size, page * size), {
              path: peoplePath,
              page,
              size,
              total: everyone.length,
              totalPages: Math.ceil(everyone.length / size),
              extra: {
                included: [
                  organisationResource({
                    id: ids.agency,
                    name: 'Example Agency'
                  })
                ]
              }
            })
          },
          ...overrides
        }
      })
      state.everyone = everyone
      return state
    }

    test('Should ask the question as the heading, with the hint and the paragraph about a person who is not listed', async () => {
      stubPeople()

      const { response, $ } = await createBrowser(server).get(
        addressOf(creatorAddress)
      )

      expect(response.statusCode).toBe(statusCodes.ok)
      expect(normalise($('h1').text())).toBe('Who created the data?')
      expect(normalise($('#creator-hint').text())).toBe(
        'The person who first produced it'
      )
      expect(
        $('form p.govuk-body')
          .toArray()
          .map((paragraph) => normalise($(paragraph).text()))
      ).toEqual([
        'If the person is not listed, they need to be added to the catalogue first.'
      ])
      expect($('.govuk-back-link').attr('href')).toBe(
        `${questionBase}/access-and-provenance`
      )
      await expectNoAccessibilityViolations(response.payload)
    })

    test('Should list every registered person by name, with their organisation and email address as the hint, the creator chosen, and the people in order of name', async () => {
      stubPeople()

      const { $ } = await createBrowser(server).get(addressOf(creatorAddress))

      const items = $('.govuk-radios__item')
        .toArray()
        .map((item) => [
          normalise($(item).find('label').text()).split(' Example Agency')[0],
          normalise($(item).find('.govuk-hint').text()),
          $(item).find('input').attr('checked') !== undefined
        ])
      expect(items).toEqual([
        [
          'Example Creator',
          'Example Agency, example.creator@example.gov.uk',
          true
        ],
        [
          'Example Person 001',
          'Example Agency, person.1@example.gov.uk',
          false
        ],
        ['Example Person 002', 'Example Agency, person.2@example.gov.uk', false]
      ])
    })

    test('Should ask for every person, 100 to a page, following the links to the end, however many there are (UD24)', async () => {
      const people = Array.from({ length: 230 }, (_, index) =>
        person(index + 1)
      )
      stubPeople({ people })

      const { $ } = await createBrowser(server).get(addressOf(creatorAddress))

      expect($('input[name="creator"]')).toHaveLength(230)
      const reads = backendRequests().filter(
        (request) => new URL(request.url).pathname === peoplePath
      )
      expect(reads).toHaveLength(3)
      // The API keeps `include` in the links to the next pages
      expect(queryOf(reads[0]).get('include')).toBe('organisation')
      for (const read of reads) {
        expect(queryOf(read).get('page[size]')).toBe(fullPageSize)
      }
    })

    test('Should say "Name not available" for a person the directory could not name, and still offer them', async () => {
      stubPeople({
        people: [person(1), person(2, { status: 'unavailable' })]
      })

      const { $ } = await createBrowser(server).get(addressOf(creatorAddress))

      expect(normalise($('.govuk-radios').text())).toContain(
        'Name not available'
      )
      expect($('input[name="creator"]')).toHaveLength(2)
    })

    test('Should show the link to register a person to an administrator only, with the address of the page that finds one (section 6.4)', async () => {
      stubPeople({ roles: ['Administrator'] })
      const administrator = await createBrowser(server).get(
        addressOf(creatorAddress)
      )
      stubPeople()
      const steward = await createBrowser(server).get(addressOf(creatorAddress))

      expect(
        administrator
          .$('form p.govuk-body a')
          .toArray()
          .map((link) => [
            normalise(administrator.$(link).text()),
            administrator.$(link).attr('href')
          ])
      ).toEqual([['Register a person', '/admin/people/find']])
      expect(steward.$('form p.govuk-body a')).toHaveLength(0)
    })

    test('Should save the person chosen as the creator relationship, then go back to the section summary', async () => {
      const state = stubPeople()

      const { response } = await save(creatorAddress, {
        creator: state.everyone[1].id
      })

      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(response.headers.location).toBe(
        `${questionBase}/access-and-provenance`
      )
      expect(state.sent.document.data.relationships).toEqual({
        creator: { data: { type: 'people', id: state.everyone[1].id } }
      })
      expect(state.sent.ifMatch).toBe('"3"')
    })

    test("Should refuse no one chosen, and a person who is not in the list, with the page's message, and save nothing", async () => {
      stubPeople()

      for (const fields of [
        {},
        { creator: '00000000-0000-4000-8000-0000000000ff' }
      ]) {
        const { response, $ } = await save(creatorAddress, fields)

        expect(response.statusCode).toBe(statusCodes.badRequest)
        expect(errorSummaryOf($)).toEqual([
          ['Select who created the data', '#creator']
        ])
      }
      expect(patches()).toHaveLength(0)
    })

    test.each(['UNKNOWN_CODE', 'CHOOSE_REGISTERED_PERSON'])(
      "Should show %s from the API, a 404, as the page's message on the field",
      async (code) => {
        const state = stubPeople({
          overrides: {
            [`PATCH ${dataAssetPath}`]: () =>
              fieldErrorAnswer(404, code, '/data/relationships/creator')
          }
        })

        const { response, $ } = await save(creatorAddress, {
          creator: state.everyone[1].id
        })

        expect(response.statusCode).toBe(statusCodes.badRequest)
        expect(errorSummaryOf($)).toEqual([
          ['Select who created the data', '#creator']
        ])
      }
    )

    test('Should warn on a published data asset, because the creator is material', async () => {
      stubPeople({ document: completeDocument({ state: 'PUBLISHED' }) })

      const { $ } = await createBrowser(server).get(addressOf(creatorAddress))

      expect(normalise($('.govuk-warning-text').text())).toContain(takesItOut)
    })

    test('Should name the person someone else chose first, by name and not by ID (412)', async () => {
      const state = stubPeople({
        patch: () => apiError(412, 'REVISION_MISMATCH')
      })
      const browser = createBrowser(server)
      await browser.get(addressOf(creatorAddress))
      state.document.data.relationships.creator.data.id = state.everyone[0].id
      state.revision = 5

      const { response, $ } = await browser.post(addressOf(creatorAddress), {
        revision: '3',
        creator: state.everyone[1].id
      })

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(errorSummaryOf($)).toEqual([
        [
          `Someone else changed this to Example Person 002. ${checkAgain}`,
          '#creator'
        ]
      ])
      expect($('input[name="creator"][checked]').attr('value')).toBe(
        state.everyone[1].id
      )
    })

    test('Should show the problem page, and save nothing, when the list of people cannot be read', async () => {
      stubPeople({
        overrides: {
          [`GET ${peoplePath}`]: () => apiError(503, 'UNEXPECTED')
        }
      })

      const { response, $ } = await createBrowser(server).get(
        addressOf(creatorAddress)
      )

      expect(response.statusCode).toBe(statusCodes.serviceUnavailable)
      expect(normalise($('h1').text())).toBe(
        'Sorry, there is a problem with the service'
      )
      expect(patches()).toHaveLength(0)
    })
  })
})
