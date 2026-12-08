import { statusCodes } from '#/server/common/constants/status-codes.js'
import { clearReferenceDataCache } from '#/server/common/helpers/catalogue-api/reference-data.js'
import { createServer } from '#/server/server.js'
import { captureLogs, normalise } from '#/test-helpers/admin.js'
import { expectNoAccessibilityViolations } from '#/test-helpers/axe.js'
import { createBrowser } from '#/test-helpers/browser.js'
import {
  backendRequests,
  jsonApiMediaType
} from '#/test-helpers/catalogue-api.js'
import { apiError, queryOf } from '#/test-helpers/catalogue-stubs.js'
import { ids as fixtureIds } from '#/test-helpers/data-asset-fixtures.js'
import {
  completeDocument,
  dataAssetPath
} from '#/test-helpers/manage-data-asset.js'
import { questionBase, stubQuestionApi } from '#/test-helpers/questions.js'
import { fieldErrorAnswer } from '#/test-helpers/records.js'

/**
 * The questions about categories, keywords and jurisdictions (UI-PAGES.md
 * section 5.5, S14, journeys 2 and 3 criteria 7, 8 and 15, REG-AC-023,
 * REG-AC-027, REG-AC-046, REG-AC-047). How every question page saves and fails
 * is in question-pages.test.js.
 */

const keywordsAddress = `${questionBase}/classification/keywords`
const keywordsPointer = '/data/relationships/keywords/data'
const checkAgain = 'Check your answer, then save it again'
const takesItOut =
  'Saving a change will take this data asset out of the catalogue until you publish it again.'
const problemTitle = 'Sorry, there is a problem with the service'
const tooMany = 'Enter 30 keywords or fewer'
const tooLong = 'Each keyword must be 200 characters or fewer'
const none = 'Enter at least one keyword'
const tooMuch = 'Enter 30 keywords or fewer, each 200 characters or fewer'

describe('The classification questions (UI-PAGES.md section 5.5)', () => {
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

  async function save(path, fields, { browser } = {}) {
    const user = browser ?? createBrowser(server)
    await user.get(addressOf(path))
    return {
      ...(await user.post(addressOf(path), { revision: '3', ...fields })),
      browser: user
    }
  }

  function requestsTo(method, path) {
    return backendRequests().filter(
      (request) =>
        request.method === method && new URL(request.url).pathname === path
    )
  }

  const patches = () => requestsTo('PATCH', dataAssetPath)
  const keywordPosts = () => requestsTo('POST', '/v1/keywords')

  function errorSummaryOf($) {
    return $('.govuk-error-summary__list a')
      .toArray()
      .map((link) => [normalise($(link).text()), $(link).attr('href')])
  }

  describe.each([
    {
      path: 'classification/categories',
      field: 'categories',
      question: 'Which categories describe this data asset?',
      message: 'Select at least one category',
      listType: 'categories',
      saved: ['MOVEMENT', 'HEALTH'],
      names: { MOVEMENT: 'Animal Movement', HEALTH: 'Animal Health' }
    },
    {
      path: 'classification/jurisdictions',
      field: 'jurisdictions',
      question: 'Where does this data asset apply?',
      message: 'Select at least one jurisdiction',
      listType: 'jurisdictions',
      saved: [],
      names: { 'GB-ENG': 'England', 'GB-WLS': 'Wales' }
    }
  ])('$path, which is answered by ticking boxes', (page) => {
    const [first, second] = Object.keys(page.names)

    function boxes($) {
      return $(`input[name="${page.field}"]`)
        .toArray()
        .map((input) => [
          $(input).attr('value'),
          normalise($(`label[for="${$(input).attr('id')}"]`).text()),
          $(input).attr('checked') !== undefined
        ])
    }

    test('Should ask the question as the heading, with every value of the list as a checkbox, by name, and "Select all that apply"', async () => {
      stubQuestionApi()

      const { response, $ } = await createBrowser(server).get(
        addressOf(page.path)
      )

      expect(response.statusCode).toBe(statusCodes.ok)
      expect(normalise($('h1').text())).toBe(page.question)
      expect($('fieldset legend h1')).toHaveLength(1)
      expect(normalise($(`#${page.field}-hint`).text())).toBe(
        'Select all that apply'
      )
      expect(boxes($).map(([value, name]) => [value, name])).toEqual(
        Object.entries(page.names)
      )
      await expectNoAccessibilityViolations(response.payload)
    })

    test('Should tick the ones that are saved', async () => {
      const document = completeDocument({ state: 'DRAFT' })
      document.data.relationships[page.field] = {
        data: [{ type: page.listType, id: second }]
      }
      stubQuestionApi({ document })

      const { $ } = await createBrowser(server).get(addressOf(page.path))

      expect(boxes($).filter(([, , checked]) => checked)).toEqual([
        [second, page.names[second], true]
      ])
    })

    test('Should save the boxes ticked as the relationship, replacing it in full, and go back to the section summary (REG-AC-047)', async () => {
      const state = stubQuestionApi()

      const { response } = await save(page.path, {
        [page.field]: [first, second]
      })

      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(response.headers.location).toBe(`${questionBase}/classification`)
      expect(state.sent.ifMatch).toBe('"3"')
      expect(state.sent.document.data).toEqual({
        type: 'dataAssets',
        id: expect.any(String),
        relationships: {
          [page.field]: {
            data: [
              { type: page.listType, id: first },
              { type: page.listType, id: second }
            ]
          }
        }
      })
    })

    test('Should save one box ticked, and a box ticked twice once', async () => {
      const state = stubQuestionApi()

      await save(page.path, { [page.field]: first })
      const single = state.sent.document.data.relationships[page.field].data
      await save(page.path, { [page.field]: [first, first] })
      const repeated = state.sent.document.data.relationships[page.field].data

      expect(single).toEqual([{ type: page.listType, id: first }])
      expect(repeated).toEqual([{ type: page.listType, id: first }])
    })

    test("Should refuse no box ticked, with the page's message, and save nothing", async () => {
      stubQuestionApi()

      const { response, $ } = await save(page.path, {})

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(errorSummaryOf($)).toEqual([[page.message, `#${page.field}`]])
      expect(normalise($(`#${page.field}-error`).text())).toBe(
        `Error: ${page.message}`
      )
      expect(patches()).toHaveLength(0)
      await expectNoAccessibilityViolations(response.payload)
    })

    test('Should refuse a code the page did not offer, even with others that it did, and send nothing', async () => {
      stubQuestionApi()

      const { response, $ } = await save(page.path, {
        [page.field]: [first, 'NOT_OFFERED']
      })

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(errorSummaryOf($)).toEqual([[page.message, `#${page.field}`]])
      expect(patches()).toHaveLength(0)
    })

    test('Should keep the boxes the user ticked when the page shows an error from the API', async () => {
      stubQuestionApi({
        overrides: {
          [`PATCH ${dataAssetPath}`]: () =>
            fieldErrorAnswer(
              404,
              'UNKNOWN_CODE',
              `/data/relationships/${page.field}/data`
            )
        }
      })

      const { response, $ } = await save(page.path, { [page.field]: [second] })

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(errorSummaryOf($)).toEqual([[page.message, `#${page.field}`]])
      expect(boxes($).filter(([, , checked]) => checked)).toEqual([
        [second, page.names[second], true]
      ])
    })

    test('Should warn on a published data asset, because the answer is material (MNT-AC-013)', async () => {
      stubQuestionApi({ document: completeDocument({ state: 'PUBLISHED' }) })

      const { $, response } = await createBrowser(server).get(
        addressOf(page.path)
      )

      expect(normalise($('.govuk-warning-text').text())).toContain(takesItOut)
      await expectNoAccessibilityViolations(response.payload)
    })

    test('Should name every saved value, not codes, when someone else changed them first (412)', async () => {
      const state = stubQuestionApi({
        patch: () => apiError(412, 'REVISION_MISMATCH')
      })
      const browser = createBrowser(server)
      await browser.get(addressOf(page.path))
      state.document.data.relationships[page.field] = {
        data: [
          { type: page.listType, id: first },
          { type: page.listType, id: second }
        ]
      }
      state.revision = 9

      const { response, $ } = await browser.post(addressOf(page.path), {
        revision: '3',
        [page.field]: [first]
      })

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(errorSummaryOf($)).toEqual([
        [
          `Someone else changed this to ${page.names[first]}, ${page.names[second]}. ${checkAgain}`,
          `#${page.field}`
        ]
      ])
      expect(boxes($).filter(([, , checked]) => checked)).toEqual([
        [first, page.names[first], true]
      ])
      expect($('input[name="revision"]').attr('value')).toBe('9')
      await expectNoAccessibilityViolations(response.payload)
    })
  })

  describe('Keywords (S14, REG-AC-046)', () => {
    function stubKeywords({ overrides = {}, ...options } = {}) {
      const created = []
      const state = stubQuestionApi({
        ...options,
        overrides: {
          'POST /v1/keywords': async (request) => {
            const { name } = (await request.json()).data.attributes
            created.push(name)
            const key = name.toLowerCase().replaceAll(/[^a-z0-9]/g, '')
            return [
              JSON.stringify({
                data: {
                  type: 'keywords',
                  id: `00000000-0000-4000-8000-${String(created.length).padStart(12, '0')}`,
                  attributes: { name, languageCode: 'en' },
                  meta: { key }
                }
              }),
              {
                status: 201,
                headers: { 'content-type': jsonApiMediaType }
              }
            ]
          },
          ...overrides
        }
      })
      state.created = created
      return state
    }

    const idOf = (number) =>
      `00000000-0000-4000-8000-${String(number).padStart(12, '0')}`

    test('Should ask for each keyword on a new line, with the saved ones in the box, and read the data asset with its keywords', async () => {
      stubKeywords()

      const { response, $ } = await createBrowser(server).get(keywordsAddress)

      expect(response.statusCode).toBe(statusCodes.ok)
      expect(normalise($('h1').text())).toBe('Add keywords')
      expect($('label h1, h1 label')).toHaveLength(1)
      expect($('textarea#keywords')).toHaveLength(1)
      expect($('#keywords').val()).toBe('Movement\nSymudiad')
      expect(normalise($('#keywords-hint').text())).toBe(
        'Enter each keyword on a new line, for example cattle'
      )
      const read = backendRequests().find(
        (request) =>
          request.method === 'GET' &&
          new URL(request.url).pathname === dataAssetPath
      )
      expect(queryOf(read).get('include')).toBe('keywords')
      await expectNoAccessibilityViolations(response.payload)
    })

    test('Should show text from the API as text in the box, never as markup', async () => {
      const document = completeDocument({ state: 'DRAFT' })
      document.included.find(
        ({ id }) => id === document.data.relationships.keywords.data[0].id
      ).attributes.name = '<script>alert(1)</script>'
      stubKeywords({ document })

      const { $ } = await createBrowser(server).get(keywordsAddress)

      expect($('main script')).toHaveLength(0)
      expect($('#keywords').val()).toContain('<script>alert(1)</script>')
    })

    test('Should find or add each keyword at the same time, then save the list of IDs in the order of the lines, with no language of its own', async () => {
      const state = stubKeywords()

      const { response } = await save('classification/keywords', {
        keywords: 'cattle\r\nsheep\r\ngoats'
      })

      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(response.headers.location).toBe(`${questionBase}/classification`)
      expect(state.created.toSorted()).toEqual(['cattle', 'goats', 'sheep'])
      expect(keywordPosts()).toHaveLength(3)
      for (const post of keywordPosts()) {
        const sent = JSON.parse(await post.clone().text())
        expect(sent.data.attributes).not.toHaveProperty('languageCode')
        expect(sent.data.type).toBe('keywords')
      }
      expect(state.sent.document.data.relationships.keywords.data).toEqual(
        state.created.map((name) => ({
          type: 'keywords',
          id: idOf(state.created.indexOf(name) + 1)
        }))
      )
      expect(state.sent.ifMatch).toBe('"3"')
      expect(Object.keys(state.sent.document.data)).not.toContain('attributes')
    })

    test('Should keep the ID of a keyword the data asset already has, by name and ignoring case, and add only the new ones', async () => {
      const state = stubKeywords()

      const { response } = await save('classification/keywords', {
        keywords: 'movement\r\nGoats\r\nSYMUDIAD'
      })

      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(state.created).toEqual(['Goats'])
      expect(keywordPosts()).toHaveLength(1)
      expect(state.sent.document.data.relationships.keywords.data).toEqual([
        { type: 'keywords', id: fixtureIds.keyword },
        { type: 'keywords', id: idOf(1) },
        { type: 'keywords', id: fixtureIds.welshKeyword }
      ])
    })

    test("Should show a keyword the API refused when it was added as an error on the keywords, with the page's words", async () => {
      stubKeywords({
        overrides: {
          'POST /v1/keywords': () =>
            fieldErrorAnswer(400, 'TOO_LONG', '/data/attributes/name')
        }
      })

      const { response, $ } = await save('classification/keywords', {
        keywords: 'a keyword the API will not take'
      })

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(errorSummaryOf($)).toEqual([[tooLong, '#keywords']])
      expect($('#keywords').val()).toBe('a keyword the API will not take')
      expect(patches()).toHaveLength(0)
    })

    test('Should ignore blank lines and a repeat in another case, so "CATTLE" reuses "cattle" (REG-AC-046)', async () => {
      const state = stubKeywords()

      await save('classification/keywords', {
        keywords: '\r\ncattle\r\n\r\n  CATTLE  \r\nSheep\r\n'
      })

      expect(state.created).toEqual(['cattle', 'Sheep'])
      expect(state.sent.document.data.relationships.keywords.data).toHaveLength(
        2
      )
    })

    test("Should accept 30 keywords, and keep to the API's own limit of 30 new keywords in one save", async () => {
      const state = stubKeywords()
      const thirty = Array.from(
        { length: 30 },
        (_, index) => `keyword ${index}`
      )

      const { response } = await save('classification/keywords', {
        keywords: thirty.join('\r\n')
      })

      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(keywordPosts()).toHaveLength(30)
      expect(state.sent.document.data.relationships.keywords.data).toHaveLength(
        30
      )
    })

    test.each([
      [
        'more than 30 keywords',
        Array.from({ length: 31 }, (_, i) => `k${i}`).join('\r\n'),
        tooMany
      ],
      ['a keyword of more than 200 characters', 'x'.repeat(201), tooLong],
      ['no keyword', '', none],
      ['only blank lines', ' \r\n\r\n ', none],
      [
        'an answer longer than 30 keywords of 200 characters',
        `${'x'.repeat(200)}\r\n`.repeat(31),
        tooMuch
      ]
    ])(
      'Should refuse %s with its message, keep the answer, and call nothing (REG-AC-023)',
      async (_what, keywords, message) => {
        stubKeywords()

        const { response, $ } = await save('classification/keywords', {
          keywords
        })

        expect(response.statusCode).toBe(statusCodes.badRequest)
        expect(errorSummaryOf($)).toEqual([[message, '#keywords']])
        expect(normalise($('#keywords-error').text())).toBe(`Error: ${message}`)
        const lines = (text) => text.replaceAll('\r\n', '\n').trim()
        expect(lines($('#keywords').val())).toBe(lines(keywords))
        expect(keywordPosts()).toHaveLength(0)
        expect(patches()).toHaveLength(0)
        await expectNoAccessibilityViolations(response.payload)
      }
    )

    test('Should refuse 12,000 keywords quickly, before anything is split or sent (REG-AC-023)', async () => {
      stubKeywords()
      const keywords = Array.from({ length: 12000 }, (_, i) => `k${i}`).join(
        '\r\n'
      )
      const started = Date.now()

      const { response } = await save('classification/keywords', { keywords })

      expect(Date.now() - started).toBeLessThan(1000)
      expect(response.statusCode).toBeGreaterThanOrEqual(statusCodes.badRequest)
      expect(keywordPosts()).toHaveLength(0)
      expect(patches()).toHaveLength(0)
    })

    test.each([
      ['TOO_MANY_ITEMS', 400, tooMany],
      ['TOO_LONG', 400, tooLong],
      ['REQUIRED', 400, none]
    ])(
      "Should show %s from the API on the keywords with the page's words",
      async (code, status, message) => {
        stubKeywords({
          overrides: {
            [`PATCH ${dataAssetPath}`]: () =>
              fieldErrorAnswer(status, code, keywordsPointer)
          }
        })

        const { response, $ } = await save('classification/keywords', {
          keywords: 'cattle'
        })

        expect(response.statusCode).toBe(statusCodes.badRequest)
        expect(errorSummaryOf($)).toEqual([[message, '#keywords']])
        expect($('#keywords').val()).toBe('cattle')
      }
    )

    test('Should show the problem page for a keyword the API does not know, which only a defect in the UI causes', async () => {
      stubKeywords({
        overrides: {
          [`PATCH ${dataAssetPath}`]: () =>
            fieldErrorAnswer(404, 'UNKNOWN_KEYWORD', keywordsPointer)
        }
      })

      const { response, $ } = await save('classification/keywords', {
        keywords: 'cattle'
      })

      expect(response.statusCode).toBe(statusCodes.internalServerError)
      expect(normalise($('h1').text())).toBe(problemTitle)
    })

    test('Should show the problem page with status 429 and save nothing when the keyword limit is reached', async () => {
      stubKeywords({
        overrides: {
          'POST /v1/keywords': () =>
            apiError(429, 'TOO_MANY_REQUESTS', { 'retry-after': '30' })
        }
      })

      const { response, $ } = await save('classification/keywords', {
        keywords: 'cattle\r\nsheep'
      })

      expect(response.statusCode).toBe(statusCodes.tooManyRequests)
      expect(normalise($('h1').text())).toBe(problemTitle)
      expect(patches()).toHaveLength(0)
    })

    test('Should say the answer may not have been saved when adding a keyword fails in the backend', async () => {
      stubKeywords({
        overrides: { 'POST /v1/keywords': () => apiError(500, 'UNEXPECTED') }
      })

      const { response, $ } = await save('classification/keywords', {
        keywords: 'cattle'
      })

      expect(response.statusCode).toBe(statusCodes.serviceUnavailable)
      expect(normalise($('main p').first().text())).toContain(
        'Your answer may not have been saved.'
      )
      expect(patches()).toHaveLength(0)
    })

    test('Should keep the keywords it added, which are a shared list, when the save that follows fails with a conflict', async () => {
      const state = stubKeywords({
        patch: () => apiError(412, 'REVISION_MISMATCH')
      })

      const { response } = await save('classification/keywords', {
        keywords: 'cattle'
      })

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(state.created).toEqual(['cattle'])
    })

    test('Should name the keywords someone else saved, marking a Welsh one with lang="cy", when they changed it first (412, WCAG 3.1.2)', async () => {
      const state = stubKeywords({
        patch: () => apiError(412, 'REVISION_MISMATCH')
      })
      state.document = completeDocument({ state: 'DRAFT' })
      state.revision = 7

      const { response, $ } = await save('classification/keywords', {
        keywords: 'cattle'
      })

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(normalise($('#keywords-error').text())).toBe(
        `Error: Someone else changed this to Movement, Symudiad. ${checkAgain}`
      )
      const welsh = $(
        '#keywords-error [lang="cy"], .govuk-error-summary [lang="cy"]'
      )
      expect(
        welsh.toArray().map((element) => normalise($(element).text()))
      ).toEqual(['Symudiad', 'Symudiad'])
      expect($('#keywords').val()).toBe('cattle')
      await expectNoAccessibilityViolations(response.payload)
    })

    test('Should never turn a saved keyword into markup in the conflict message', async () => {
      const document = completeDocument({ state: 'DRAFT' })
      const [firstKeyword] = document.data.relationships.keywords.data
      document.included.find(
        ({ id }) => id === firstKeyword.id
      ).attributes.name = '<img src=x onerror=alert(1)>'
      stubKeywords({
        document,
        patch: () => apiError(412, 'REVISION_MISMATCH')
      })

      const { $, response } = await save('classification/keywords', {
        keywords: 'cattle'
      })

      expect($('main img')).toHaveLength(0)
      expect(response.payload).not.toContain('<img src=x')
    })

    test('Should warn on a published data asset, because keywords are material, and save without a change when they are the same (REG-AC-027)', async () => {
      const state = stubKeywords({
        document: completeDocument({ state: 'PUBLISHED' })
      })
      const opened = await createBrowser(server).get(keywordsAddress)

      const { response } = await save('classification/keywords', {
        keywords: 'Movement\r\nSymudiad'
      })

      expect(normalise(opened.$('.govuk-warning-text').text())).toContain(
        takesItOut
      )
      // The API says nothing changed, so nothing is sent back to Draft
      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(state.patches).toBe(1)
    })
  })
})
