import { statusCodes } from '#/server/common/constants/status-codes.js'
import { clearReferenceDataCache } from '#/server/common/helpers/catalogue-api/reference-data.js'
import { createServer } from '#/server/server.js'
import { captureLogs, normalise } from '#/test-helpers/admin.js'
import { expectNoAccessibilityViolations } from '#/test-helpers/axe.js'
import { createBrowser } from '#/test-helpers/browser.js'
import { backendRequests } from '#/test-helpers/catalogue-api.js'
import { dataAssetPath } from '#/test-helpers/manage-data-asset.js'
import { questionBase, stubQuestionApi } from '#/test-helpers/questions.js'
import { fieldErrorAnswer } from '#/test-helpers/records.js'

/**
 * The About section's questions (UI-PAGES.md section 5.5): the title, the
 * description, the type, the domain and the version. How every question page
 * saves and fails is in question-pages.test.js.
 */

const serviceName = 'Livestock Data Catalogue'
const personalDataHint =
  'do not include personal data or anything above OFFICIAL'

describe('The About questions (UI-PAGES.md section 5.5, journeys 2 and 3 criteria 7 and 8)', () => {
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

  async function save(path, fields) {
    const browser = createBrowser(server)
    await browser.get(addressOf(path))
    return browser.post(addressOf(path), { revision: '3', ...fields })
  }

  function patches() {
    return backendRequests().filter((request) => request.method === 'PATCH')
  }

  function errorSummaryOf($) {
    return $('.govuk-error-summary__list a')
      .toArray()
      .map((link) => [normalise($(link).text()), $(link).attr('href')])
  }

  test.each([
    ['about/title', 'What is the data asset called?'],
    ['about/description', 'Describe the data asset'],
    ['about/type', 'What type of data is it?'],
    ['about/domain', 'Which livestock domain is it in?'],
    ['about/version', 'What version is it? (optional)']
  ])(
    'Should open %s with the question as its title and its heading, and the title as the caption',
    async (path, question) => {
      const state = stubQuestionApi()

      const { response, $ } = await createBrowser(server).get(addressOf(path))

      expect(response.statusCode).toBe(statusCodes.ok)
      expect($('title').text()).toContain(`${question} – ${serviceName}`)
      expect(normalise($('h1').text())).toBe(question)
      expect(normalise($('.govuk-caption-l').text())).toBe(
        state.document.data.attributes.titleName
      )
      expect($('.govuk-back-link').attr('href')).toBe(`${questionBase}/about`)
      await expectNoAccessibilityViolations(response.payload)
    }
  )

  describe('The description', () => {
    test('Should be a character count of 2,000, with the saved answer and the hint about personal data (UI-PAGES.md section 1)', async () => {
      const state = stubQuestionApi()

      const { $ } = await createBrowser(server).get(
        addressOf('about/description')
      )

      expect(
        $('#description')
          .closest('.govuk-character-count')
          .attr('data-maxlength')
      ).toBe('2000')
      expect($('#description').val()).toBe(
        state.document.data.attributes.description
      )
      expect(normalise($('#description-hint').text())).toBe(
        `Say what data it contains, why it exists and how it can be used – ${personalDataHint}`
      )
    })
  })

  describe('The version', () => {
    test('Should be an optional box of width 10, with the hint', async () => {
      stubQuestionApi()

      const { $ } = await createBrowser(server).get(addressOf('about/version'))

      expect($('#versionNumber').hasClass('govuk-input--width-10')).toBe(true)
      expect(normalise($('#versionNumber-hint').text())).toBe(
        'For example, 2.3'
      )
    })

    test('Should save a version, and show it back next time', async () => {
      const state = stubQuestionApi()

      const { response } = await save('about/version', { versionNumber: '2.3' })

      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(state.sent.document.data.attributes).toEqual({
        versionNumber: '2.3'
      })
    })
  })

  describe.each([
    {
      path: 'about/type',
      field: 'dataAssetType',
      listType: 'dataAssetTypes',
      message: 'Select the type of data',
      saved: 'MASTER_DATA',
      other: 'REFERENCE_DATA',
      otherName: 'Reference Data'
    },
    {
      path: 'about/domain',
      field: 'domain',
      listType: 'domains',
      message: 'Select the domain',
      saved: 'ANIMAL',
      other: 'HOLDING',
      otherName: 'Holding'
    }
  ])('$path, which is answered from a list', (page) => {
    function choices($) {
      return $(`input[name="${page.field}"]`)
        .toArray()
        .map((input) => [
          $(input).attr('value'),
          normalise($(`label[for="${$(input).attr('id')}"]`).text()),
          $(input).attr('checked') !== undefined
        ])
    }

    test('Should offer every value of the list as a radio, by name, with the saved one chosen', async () => {
      stubQuestionApi()

      const { $, response } = await createBrowser(server).get(
        addressOf(page.path)
      )

      const offered = choices($)
      expect(offered.length).toBeGreaterThanOrEqual(2)
      expect(offered.find(([value]) => value === page.saved)?.[2]).toBe(true)
      expect(offered.filter(([, , checked]) => checked)).toHaveLength(1)
      expect(offered.map(([, name]) => name)).toContain(page.otherName)
      expect($('fieldset legend h1')).toHaveLength(1)
      await expectNoAccessibilityViolations(response.payload)
    })

    test('Should save the radio chosen as the relationship, with its type and code', async () => {
      const state = stubQuestionApi()

      const { response } = await save(page.path, { [page.field]: page.other })

      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(state.sent.document.data).toEqual({
        type: 'dataAssets',
        id: expect.any(String),
        relationships: {
          [page.field]: { data: { type: page.listType, id: page.other } }
        }
      })
    })

    test("Should refuse no answer, with the page's own message, and save nothing", async () => {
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

    test('Should refuse a code the page did not offer, and send nothing to the API', async () => {
      stubQuestionApi()

      const { response, $ } = await save(page.path, {
        [page.field]: 'NOT_OFFERED'
      })

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(errorSummaryOf($)).toEqual([[page.message, `#${page.field}`]])
      expect(patches()).toHaveLength(0)
    })

    test('Should refuse two answers where one is expected, as a changed form', async () => {
      stubQuestionApi()

      const { response } = await save(page.path, {
        [page.field]: [page.saved, page.other]
      })

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(patches()).toHaveLength(0)
    })

    test.each([
      ['the relationship', `/data/relationships/${page.field}`],
      ['its data', `/data/relationships/${page.field}/data`]
    ])(
      "Should show an unknown code, a 404 from the API, as the page's message on the field, by the pointer to %s",
      async (_what, pointer) => {
        stubQuestionApi({
          overrides: {
            [`PATCH ${dataAssetPath}`]: () =>
              fieldErrorAnswer(404, 'UNKNOWN_CODE', pointer)
          }
        })

        const { response, $ } = await save(page.path, {
          [page.field]: page.other
        })

        expect(response.statusCode).toBe(statusCodes.badRequest)
        expect(errorSummaryOf($)).toEqual([[page.message, `#${page.field}`]])
      }
    )

    test('Should name the saved value, not its code, when someone else changed it first (412)', async () => {
      const state = stubQuestionApi({
        patch: () => fieldErrorAnswer(412, 'REVISION_MISMATCH')
      })
      const browser = createBrowser(server)
      await browser.get(addressOf(page.path))
      state.document.data.relationships[page.field].data.id = page.other
      state.revision = 6

      const { $ } = await browser.post(addressOf(page.path), {
        revision: '3',
        [page.field]: page.saved
      })

      expect(errorSummaryOf($)).toEqual([
        [
          `Someone else changed this to ${page.otherName}. Check your answer, then save it again`,
          `#${page.field}`
        ]
      ])
      expect($(`input[value="${page.saved}"]`).attr('checked')).toBeDefined()
    })
  })

  test("Should show each type's description as the hint of its radio", async () => {
    stubQuestionApi()

    const { $ } = await createBrowser(server).get(addressOf('about/type'))

    const hint = normalise(
      $('input[value="MASTER_DATA"]')
        .closest('.govuk-radios__item')
        .find('.govuk-hint')
        .text()
    )
    expect(hint).toBe(
      'Core business entities such as animals, holdings and keepers'
    )
    // Each value has its own description
    expect(
      normalise(
        $('input[value="REFERENCE_DATA"]')
          .closest('.govuk-radios__item')
          .find('.govuk-hint')
          .text()
      )
    ).toBe('Controlled lists such as breeds and species')
  })

  test('Should leave a value with no description with no hint', async () => {
    stubQuestionApi()

    const { $ } = await createBrowser(server).get(addressOf('about/domain'))

    expect($('.govuk-radios__item .govuk-hint')).toHaveLength(0)
  })
})
