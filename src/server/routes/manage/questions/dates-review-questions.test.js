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
  dataAssetPath
} from '#/test-helpers/manage-data-asset.js'
import { questionBase, stubQuestionApi } from '#/test-helpers/questions.js'
import { fieldErrorAnswer } from '#/test-helpers/records.js'

/**
 * The questions about dates and coverage, and about the review frequency
 * (UI-PAGES.md section 5.5, journeys 2 and 3 criteria 7, 8, 15 and 24,
 * REG-AC-041 to REG-AC-045, REG-AC-049, MNT-AC-020, MNT-AC-045, MNT-AC-046).
 * How every question page saves and fails is in question-pages.test.js.
 */

const takesItOut =
  'Saving a change will take this data asset out of the catalogue until you publish it again.'
const seenAtOnce =
  'Catalogue users will see this change as soon as you save it.'
const checkAgain = 'Check your answer, then save it again'
const pointer = (member) => `/data/attributes/${member}`

describe('The dates and review questions (UI-PAGES.md section 5.5)', () => {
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

  /** A data asset in a state, with these attributes, and these removed */
  function documentWith(
    attributes = {},
    { state = 'DRAFT', without = [] } = {}
  ) {
    const document = completeDocument({ state })
    Object.assign(document.data.attributes, attributes)
    for (const member of without) {
      delete document.data.attributes[member]
    }
    return document
  }

  async function save(path, fields) {
    const browser = createBrowser(server)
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

  function boxesOf($, id) {
    return ['day', 'month', 'year'].map((part) => $(`#${id}-${part}`).val())
  }

  function markedBoxesOf($, id) {
    return ['day', 'month', 'year'].filter((part) =>
      $(`#${id}-${part}`).hasClass('govuk-input--error')
    )
  }

  function date(id, day, month, year) {
    return {
      [`${id}-day`]: day,
      [`${id}-month`]: month,
      [`${id}-year`]: year
    }
  }

  describe('A date asked on its own (created, last changed)', () => {
    const created = {
      path: 'dates/created',
      id: 'creationDate',
      question: 'When was the data asset created?',
      required: 'Enter the date the data asset was created',
      real: 'The date the data asset was created must be a real date',
      mustInclude: 'The date the data asset was created must include a'
    }
    const lastChanged = {
      path: 'dates/last-changed',
      id: 'modificationDate',
      question: 'When was the data last changed?',
      required: 'Enter the date the data was last changed',
      real: 'The date the data was last changed must be a real date',
      mustInclude: 'The date the data was last changed must include a'
    }

    describe.each([created, lastChanged])('$path', (page) => {
      test('Should ask the question as the heading of a Date input, with the date saved in its boxes and the hint', async () => {
        stubQuestionApi({
          document: documentWith({ [page.id]: '2026-03-05' })
        })

        const { response, $ } = await createBrowser(server).get(
          addressOf(page.path)
        )

        expect(response.statusCode).toBe(statusCodes.ok)
        expect($('title').text()).toContain(page.question)
        expect(normalise($('h1').text())).toBe(page.question)
        expect($('fieldset legend h1')).toHaveLength(1)
        expect($('.govuk-date-input')).toHaveLength(1)
        expect(boxesOf($, page.id)).toEqual(['5', '3', '2026'])
        expect($(`#${page.id}-day`).attr('name')).toBe(`${page.id}-day`)
        expect($(`#${page.id}-day`).hasClass('govuk-input--width-2')).toBe(true)
        expect($(`#${page.id}-year`).hasClass('govuk-input--width-4')).toBe(
          true
        )
        expect($('.govuk-back-link').attr('href')).toBe(`${questionBase}/dates`)
        await expectNoAccessibilityViolations(response.payload)
      })

      test('Should show empty boxes when there is no date yet', async () => {
        stubQuestionApi({ document: documentWith({}, { without: [page.id] }) })

        const { $ } = await createBrowser(server).get(addressOf(page.path))

        expect(boxesOf($, page.id)).toEqual(['', '', ''])
      })

      test.each([
        ['numbers', '5', '3', '2026', '2026-03-05'],
        ['a month name', '5', 'March', '2026', '2026-03-05'],
        ['a short month name', '27', 'Nov', '2026', '2026-11-27'],
        ['spaces round the boxes', ' 5 ', ' 3 ', ' 2026 ', '2026-03-05'],
        ['a leap day', '29', '2', '2024', '2024-02-29']
      ])(
        'Should save %s as a calendar date, and go back to the section summary',
        async (_what, day, month, year, iso) => {
          const state = stubQuestionApi()

          const { response } = await save(
            page.path,
            date(page.id, day, month, year)
          )

          expect(response.statusCode).toBe(statusCodes.seeOther)
          expect(response.headers.location).toBe(`${questionBase}/dates`)
          expect(state.sent.document.data.attributes).toEqual({
            [page.id]: iso
          })
          expect(state.sent.ifMatch).toBe('"3"')
        }
      )

      test('Should refuse a date left out, with "Enter [date name]", linking to the first box, and save nothing (criterion 8)', async () => {
        stubQuestionApi()

        const { response, $ } = await save(page.path, date(page.id, '', '', ''))

        expect(response.statusCode).toBe(statusCodes.badRequest)
        expect(errorSummaryOf($)).toEqual([[page.required, `#${page.id}-day`]])
        expect(normalise($(`#${page.id}-error`).text())).toBe(
          `Error: ${page.required}`
        )
        expect(markedBoxesOf($, page.id)).toEqual(['day', 'month', 'year'])
        expect(patches()).toHaveLength(0)
        await expectNoAccessibilityViolations(response.payload)
      })

      test.each([
        ['', '3', '2026', 'day', ['day']],
        ['5', '', '2026', 'month', ['month']],
        ['5', '3', '', 'year', ['year']],
        ['', '', '2026', 'day and month', ['day', 'month']]
      ])(
        'Should say which part is missing for %s %s %s, and mark only those boxes (REG-AC-043)',
        async (day, month, year, missing, marked) => {
          stubQuestionApi()

          const { $ } = await save(page.path, date(page.id, day, month, year))

          expect(errorSummaryOf($)).toEqual([
            [`${page.mustInclude} ${missing}`, `#${page.id}-${marked[0]}`]
          ])
          expect(markedBoxesOf($, page.id)).toEqual(marked)
          expect(boxesOf($, page.id)).toEqual([day, month, year])
        }
      )

      test.each([
        ['30', '2', '2025'],
        ['31', '4', '2025'],
        ['29', '2', '2025']
      ])(
        'Should say %s %s %s must be a real date, mark every box, and keep the answer (REG-AC-041, REG-AC-043)',
        async (day, month, year) => {
          stubQuestionApi()

          const { response, $ } = await save(
            page.path,
            date(page.id, day, month, year)
          )

          expect(response.statusCode).toBe(statusCodes.badRequest)
          expect(errorSummaryOf($)).toEqual([[page.real, `#${page.id}-day`]])
          expect(markedBoxesOf($, page.id)).toEqual(['day', 'month', 'year'])
          expect(boxesOf($, page.id)).toEqual([day, month, year])
          expect($('title').text()).toContain('Error: ')
        }
      )

      test('Should say the year must include 4 numbers for a 2-digit year, and mark only the year (REG-AC-043)', async () => {
        stubQuestionApi()

        const { $ } = await save(page.path, date(page.id, '5', '3', '26'))

        expect(errorSummaryOf($)).toEqual([
          ['Year must include 4 numbers', `#${page.id}-year`]
        ])
        expect(markedBoxesOf($, page.id)).toEqual(['year'])
      })

      test('Should mark only the day for a day that is not a day', async () => {
        stubQuestionApi()

        const { $ } = await save(page.path, date(page.id, '32', '3', '2026'))

        expect(errorSummaryOf($)).toEqual([[page.real, `#${page.id}-day`]])
        expect(markedBoxesOf($, page.id)).toEqual(['day'])
      })

      test.each(['NOT_A_DATE', 'NOT_A_REAL_DATE', 'REQUIRED'])(
        'Should show %s from the API on the date, with the same words, and mark every box',
        async (code) => {
          stubQuestionApi({
            overrides: {
              [`PATCH ${dataAssetPath}`]: () =>
                fieldErrorAnswer(400, code, pointer(page.id))
            }
          })

          const { response, $ } = await save(
            page.path,
            date(page.id, '5', '3', '2026')
          )

          expect(response.statusCode).toBe(statusCodes.badRequest)
          expect(errorSummaryOf($)).toEqual([
            [code === 'REQUIRED' ? page.required : page.real, `#${page.id}-day`]
          ])
          expect(markedBoxesOf($, page.id)).toEqual(['day', 'month', 'year'])
        }
      )

      test('Should warn on a published data asset, because the date is material, and name nothing but say it plainly', async () => {
        stubQuestionApi({ document: documentWith({}, { state: 'PUBLISHED' }) })

        const { $ } = await createBrowser(server).get(addressOf(page.path))

        expect(normalise($('.govuk-warning-text').text())).toContain(takesItOut)
      })

      test('Should name the date someone else saved first, as it is shown on the summary (412)', async () => {
        const state = stubQuestionApi({
          document: documentWith({ [page.id]: '2026-01-01' }),
          patch: () => apiError(412, 'REVISION_MISMATCH')
        })
        const browser = createBrowser(server)
        await browser.get(addressOf(page.path))
        state.document.data.attributes[page.id] = '2026-06-30'
        state.revision = 8

        const { response, $ } = await browser.post(addressOf(page.path), {
          revision: '3',
          ...date(page.id, '1', '2', '2026')
        })

        expect(response.statusCode).toBe(statusCodes.badRequest)
        expect(errorSummaryOf($)).toEqual([
          [
            `Someone else changed this to 30 June 2026. ${checkAgain}`,
            `#${page.id}-day`
          ]
        ])
        expect(boxesOf($, page.id)).toEqual(['1', '2', '2026'])
        expect($('input[name="revision"]').attr('value')).toBe('8')
        await expectNoAccessibilityViolations(response.payload)
      })
    })

    test('Should give the hint of the last-changed question about the data itself', async () => {
      stubQuestionApi()

      const { $ } = await createBrowser(server).get(
        addressOf('dates/last-changed')
      )

      expect(normalise($('#modificationDate-hint').text())).toBe(
        'The last change to the data itself, not to this catalogue entry – for example, 27 3 2024'
      )
    })

    test('Should give the created question the example hint', async () => {
      stubQuestionApi()

      const { $ } = await createBrowser(server).get(addressOf('dates/created'))

      expect(normalise($('#creationDate-hint').text())).toBe(
        'For example, 27 3 2024'
      )
    })

    describe('A date out of order with a date on another page (DATE_ORDER, REG-AC-044, MNT-AC-020)', () => {
      function orderError(member) {
        return {
          overrides: {
            [`PATCH ${dataAssetPath}`]: () =>
              fieldErrorAnswer(422, 'DATE_ORDER', pointer(member))
          }
        }
      }

      test('Should name the date the data was last changed, when the creation date is after it', async () => {
        stubQuestionApi({
          document: documentWith({ modificationDate: '2026-03-03' }),
          ...orderError('creationDate')
        })

        const { response, $ } = await save(
          'dates/created',
          date('creationDate', '4', '3', '2026')
        )

        expect(response.statusCode).toBe(statusCodes.badRequest)
        expect(errorSummaryOf($)).toEqual([
          [
            'The date the data asset was created must be the same as or before 3 March 2026, the date the data was last changed',
            '#creationDate-day'
          ]
        ])
        expect(markedBoxesOf($, 'creationDate')).toEqual([
          'day',
          'month',
          'year'
        ])
        expect(boxesOf($, 'creationDate')).toEqual(['4', '3', '2026'])
      })

      test('Should name the date it was accepted, when the creation date is after that', async () => {
        stubQuestionApi({
          document: documentWith({
            modificationDate: '2027-01-01',
            acceptanceDate: '2026-05-06'
          }),
          ...orderError('creationDate')
        })

        const { $ } = await save(
          'dates/created',
          date('creationDate', '7', '5', '2026')
        )

        expect(errorSummaryOf($)).toEqual([
          [
            'The date the data asset was created must be the same as or before 6 May 2026, the date it was accepted',
            '#creationDate-day'
          ]
        ])
      })

      test('Should still say so, without a date, when the API refuses and no other date is out of order any more', async () => {
        stubQuestionApi({
          document: documentWith(
            {},
            { without: ['modificationDate', 'acceptanceDate'] }
          ),
          ...orderError('creationDate')
        })

        const { $ } = await save(
          'dates/created',
          date('creationDate', '7', '5', '2026')
        )

        expect(errorSummaryOf($)).toEqual([
          [
            'The date the data asset was created must be the same as or before the other dates saved for this data asset',
            '#creationDate-day'
          ]
        ])
      })

      test('Should name the creation date, when the date the data was last changed is before it', async () => {
        stubQuestionApi({
          document: documentWith({ creationDate: '2026-03-03' }),
          ...orderError('modificationDate')
        })

        const { $ } = await save(
          'dates/last-changed',
          date('modificationDate', '2', '3', '2026')
        )

        expect(errorSummaryOf($)).toEqual([
          [
            'The date the data was last changed must be the same as or after 3 March 2026, the date it was created',
            '#modificationDate-day'
          ]
        ])
      })

      test('Should say so without a date when there is no creation date to name', async () => {
        stubQuestionApi({
          document: documentWith({}, { without: ['creationDate'] }),
          ...orderError('modificationDate')
        })

        const { $ } = await save(
          'dates/last-changed',
          date('modificationDate', '2', '3', '2026')
        )

        expect(errorSummaryOf($)[0][0]).toBe(
          'The date the data was last changed must be the same as or after the date the data asset was created'
        )
      })
    })
  })

  describe('When the data asset is valid', () => {
    const address = 'dates/valid'

    test('Should have its own heading and 2 Date inputs, "Valid from" and "Valid to (optional)", with the saved dates and the hints', async () => {
      stubQuestionApi({
        document: documentWith({
          validFromDate: '2026-01-02',
          validToDate: '2030-12-31'
        })
      })

      const { response, $ } = await createBrowser(server).get(
        addressOf(address)
      )

      expect(response.statusCode).toBe(statusCodes.ok)
      expect($('title').text()).toContain('When is the data asset valid?')
      expect(normalise($('h1').text())).toBe('When is the data asset valid?')
      expect($('.govuk-date-input')).toHaveLength(2)
      expect(
        $('fieldset legend')
          .toArray()
          .map((legend) => normalise($(legend).text()))
      ).toEqual(['Valid from', 'Valid to (optional)'])
      expect(boxesOf($, 'validFromDate')).toEqual(['2', '1', '2026'])
      expect(boxesOf($, 'validToDate')).toEqual(['31', '12', '2030'])
      expect(normalise($('#validFromDate-hint').text())).toBe(
        'For example, 27 3 2024'
      )
      expect(normalise($('#validToDate-hint').text())).toBe(
        'Leave this blank if it has no end date – for example, 27 3 2024'
      )
      await expectNoAccessibilityViolations(response.payload)
    })

    test('Should save both dates, and remove the end date when it is left blank, which is sent as null', async () => {
      const state = stubQuestionApi()

      const both = await save(address, {
        ...date('validFromDate', '1', '2', '2026'),
        ...date('validToDate', '31', '12', '2030')
      })
      const sentBoth = state.sent.document.data.attributes
      const open = await save(address, {
        ...date('validFromDate', '1', '2', '2026'),
        ...date('validToDate', '', '', '')
      })

      expect(both.response.statusCode).toBe(statusCodes.seeOther)
      expect(sentBoth).toEqual({
        validFromDate: '2026-02-01',
        validToDate: '2030-12-31'
      })
      expect(open.response.statusCode).toBe(statusCodes.seeOther)
      expect(state.sent.document.data.attributes).toEqual({
        validFromDate: '2026-02-01',
        validToDate: null
      })
    })

    test('Should refuse "Valid from" left out, and check "Valid to" when only part of it is typed, with every problem at once', async () => {
      stubQuestionApi()

      const { response, $ } = await save(address, {
        ...date('validFromDate', '', '', ''),
        ...date('validToDate', '5', '', '2030')
      })

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(errorSummaryOf($)).toEqual([
        ['Enter the date the data asset is valid from', '#validFromDate-day'],
        [
          'The date the data asset is valid to must include a month',
          '#validToDate-month'
        ]
      ])
      expect(markedBoxesOf($, 'validFromDate')).toEqual([
        'day',
        'month',
        'year'
      ])
      expect(markedBoxesOf($, 'validToDate')).toEqual(['month'])
      expect(patches()).toHaveLength(0)
      await expectNoAccessibilityViolations(response.payload)
    })

    test.each(['validFromDate', 'validToDate'])(
      'Should show a date out of order from the API, by %s, as one message that names both',
      async (member) => {
        stubQuestionApi({
          overrides: {
            [`PATCH ${dataAssetPath}`]: () =>
              fieldErrorAnswer(422, 'DATE_ORDER', pointer(member))
          }
        })

        const { response, $ } = await save(address, {
          ...date('validFromDate', '1', '2', '2027'),
          ...date('validToDate', '1', '2', '2026')
        })

        expect(response.statusCode).toBe(statusCodes.badRequest)
        expect(errorSummaryOf($)).toEqual([
          [
            'The date the data asset is valid to must be the same as or after the date it is valid from',
            `#${member}-day`
          ]
        ])
      }
    )

    test('Should name "Valid from" in the warning, because it is the only material answer on the page (UD15, REG-AC-026)', async () => {
      stubQuestionApi({ document: documentWith({}, { state: 'PUBLISHED' }) })

      const { $, response } = await createBrowser(server).get(
        addressOf(address)
      )

      expect(normalise($('.govuk-warning-text').text())).toContain(
        'Changing your answer to “Valid from” will take this data asset out of the catalogue until you publish it again.'
      )
      expect($('.govuk-inset-text')).toHaveLength(0)
      await expectNoAccessibilityViolations(response.payload)
    })

    test('Should say catalogue users see the change at once on a deprecated data asset', async () => {
      stubQuestionApi({
        document: documentWith({}, { state: 'DEPRECATED' })
      })

      const { $ } = await createBrowser(server).get(addressOf(address))

      expect(normalise($('.govuk-inset-text').text())).toBe(seenAtOnce)
      expect($('.govuk-warning-text')).toHaveLength(0)
    })

    test('Should message only the date that differs when someone else changed them first, linking to its first box (412)', async () => {
      const state = stubQuestionApi({
        document: documentWith({
          validFromDate: '2026-01-02',
          validToDate: '2030-12-31'
        }),
        patch: () => apiError(412, 'REVISION_MISMATCH')
      })
      const browser = createBrowser(server)
      await browser.get(addressOf(address))
      delete state.document.data.attributes.validToDate
      state.revision = 4

      const { response, $ } = await browser.post(addressOf(address), {
        revision: '3',
        ...date('validFromDate', '2', '1', '2026'),
        ...date('validToDate', '31', '12', '2030')
      })

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(errorSummaryOf($)).toEqual([
        [`Someone else removed this. ${checkAgain}`, '#validToDate-day']
      ])
      expect($('#validFromDate-error')).toHaveLength(0)
      expect(boxesOf($, 'validToDate')).toEqual(['31', '12', '2030'])
    })
  })

  describe('The period the data covers', () => {
    const address = 'dates/coverage'

    test('Should be optional, with its own heading and 2 Date inputs, "From" and "To"', async () => {
      stubQuestionApi({
        document: documentWith({
          coverageStartDate: '2025-01-01',
          coverageEndDate: '2025-12-31'
        })
      })

      const { response, $ } = await createBrowser(server).get(
        addressOf(address)
      )

      expect(normalise($('h1').text())).toBe(
        'What period does the data cover? (optional)'
      )
      expect(
        $('fieldset legend')
          .toArray()
          .map((legend) => normalise($(legend).text()))
      ).toEqual(['From', 'To'])
      expect(boxesOf($, 'coverageStartDate')).toEqual(['1', '1', '2025'])
      expect(boxesOf($, 'coverageEndDate')).toEqual(['31', '12', '2025'])
      await expectNoAccessibilityViolations(response.payload)
    })

    test('Should say catalogue users see the change at once on a published data asset, because no answer is material', async () => {
      stubQuestionApi({ document: documentWith({}, { state: 'PUBLISHED' }) })

      const { $ } = await createBrowser(server).get(addressOf(address))

      expect(normalise($('.govuk-inset-text').text())).toBe(seenAtOnce)
      expect($('.govuk-warning-text')).toHaveLength(0)
    })

    test('Should save a period, and remove it when both dates are left blank (REG-AC-045)', async () => {
      const state = stubQuestionApi()

      await save(address, {
        ...date('coverageStartDate', '1', '1', '2025'),
        ...date('coverageEndDate', '31', 'Dec', '2025')
      })
      const sentPeriod = state.sent.document.data.attributes
      const { response } = await save(address, {
        ...date('coverageStartDate', '', '', ''),
        ...date('coverageEndDate', '', '', '')
      })

      expect(sentPeriod).toEqual({
        coverageStartDate: '2025-01-01',
        coverageEndDate: '2025-12-31'
      })
      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(state.sent.document.data.attributes).toEqual({
        coverageStartDate: null,
        coverageEndDate: null
      })
    })

    test('Should refuse half a date, naming the start or the end of the period', async () => {
      stubQuestionApi()

      const { $ } = await save(address, {
        ...date('coverageStartDate', '1', '1', ''),
        ...date('coverageEndDate', '', '', '')
      })

      expect(errorSummaryOf($)).toEqual([
        [
          'The start of the period must include a year',
          '#coverageStartDate-year'
        ]
      ])
    })

    test.each(['coverageStartDate', 'coverageEndDate'])(
      'Should show a period that ends before it starts, from the API by %s, as one message (REG-AC-045)',
      async (member) => {
        stubQuestionApi({
          overrides: {
            [`PATCH ${dataAssetPath}`]: () =>
              fieldErrorAnswer(422, 'DATE_ORDER', pointer(member))
          }
        })

        const { response, $ } = await save(address, {
          ...date('coverageStartDate', '1', '1', '2026'),
          ...date('coverageEndDate', '1', '1', '2025')
        })

        expect(response.statusCode).toBe(statusCodes.badRequest)
        expect(errorSummaryOf($)).toEqual([
          [
            'The end of the period must be the same as or after the start',
            `#${member}-day`
          ]
        ])
      }
    )
  })

  describe('The area the data covers', () => {
    const address = 'dates/area'

    test('Should be an optional box with the hint, and the saved area', async () => {
      stubQuestionApi({
        document: documentWith({ spatialCoverageDescription: 'England' })
      })

      const { response, $ } = await createBrowser(server).get(
        addressOf(address)
      )

      expect(normalise($('h1').text())).toBe(
        'What area does the data cover? (optional)'
      )
      expect($('input#spatialCoverageDescription').val()).toBe('England')
      expect(normalise($('#spatialCoverageDescription-hint').text())).toBe(
        'For example, England'
      )
      await expectNoAccessibilityViolations(response.payload)
    })

    test('Should save the area, and remove it when it is left blank, which is sent as null', async () => {
      const state = stubQuestionApi()

      await save(address, { spatialCoverageDescription: ' England and Wales ' })
      const sentArea = state.sent.document.data.attributes
      await save(address, { spatialCoverageDescription: '' })

      expect(sentArea).toEqual({
        spatialCoverageDescription: 'England and Wales'
      })
      expect(state.sent.document.data.attributes).toEqual({
        spatialCoverageDescription: null
      })
    })

    test("Should accept 2,000 characters, the data model's limit, not the prototype's 200, and refuse more", async () => {
      stubQuestionApi()

      const fits = await save(address, {
        spatialCoverageDescription: 'x'.repeat(2000)
      })
      const long = await save(address, {
        spatialCoverageDescription: 'x'.repeat(2001)
      })

      expect(fits.response.statusCode).toBe(statusCodes.seeOther)
      expect(errorSummaryOf(long.$)).toEqual([
        [
          'Area must be 2,000 characters or fewer',
          '#spatialCoverageDescription'
        ]
      ])
    })
  })

  describe('The review frequency (MNT-AC-045, MNT-AC-046, REG-AC-049)', () => {
    const address = 'review/frequency'
    const field = 'reviewFrequencyMonthQuantity'

    test('Should be an optional number of months in a narrow box with the numeric keyboard, a "months" suffix and the hint, with the saved number', async () => {
      stubQuestionApi({ document: documentWith({ [field]: 12 }) })

      const { response, $ } = await createBrowser(server).get(
        addressOf(address)
      )

      expect(response.statusCode).toBe(statusCodes.ok)
      expect(normalise($('h1').text())).toBe(
        'How often should this entry be reviewed? (optional)'
      )
      const input = $(`#${field}`)
      expect(input.val()).toBe('12')
      expect(input.hasClass('govuk-input--width-3')).toBe(true)
      expect(input.attr('inputmode')).toBe('numeric')
      expect(input.attr('spellcheck')).toBe('false')
      expect(normalise($('.govuk-input__suffix').text())).toBe('months')
      expect(normalise($(`#${field}-hint`).text())).toBe(
        'Enter a number of months, for example 12'
      )
      expect($('.govuk-back-link').attr('href')).toBe(`${questionBase}/review`)
      await expectNoAccessibilityViolations(response.payload)
    })

    test('Should be empty when there is no review frequency', async () => {
      stubQuestionApi({ document: documentWith({}, { without: [field] }) })

      const { $ } = await createBrowser(server).get(addressOf(address))

      expect($(`#${field}`).val()).toBe('')
    })

    test.each([
      ['24', 24],
      [' 24 ', 24],
      ['2,4', 24],
      ['2 4', 24],
      ['24 months', 24],
      ['24months', 24],
      ['1 month', 1],
      ['1,20', 120]
    ])(
      'Should accept "%s" as %s months, ignoring spaces, commas and a typed unit',
      async (typed, months) => {
        const state = stubQuestionApi()

        const { response } = await save(address, { [field]: typed })

        expect(response.statusCode).toBe(statusCodes.seeOther)
        expect(response.headers.location).toBe(`${questionBase}/review`)
        expect(state.sent.document.data.attributes).toEqual({ [field]: months })
      }
    )

    test('Should remove the review frequency when it is left blank, which is sent as null (REG-AC-049)', async () => {
      const state = stubQuestionApi()

      const { response } = await save(address, { [field]: '  ' })

      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(state.sent.document.data.attributes).toEqual({ [field]: null })
    })

    test.each(['1.5', '-1', 'twelve', '12 weeks', '1e3', '12 x 2'])(
      'Should refuse "%s" as not a whole number of months, keep it in the box, and save nothing (MNT-AC-046)',
      async (typed) => {
        stubQuestionApi()

        const { response, $ } = await save(address, { [field]: typed })

        expect(response.statusCode).toBe(statusCodes.badRequest)
        expect(errorSummaryOf($)).toEqual([
          [
            'Enter the review frequency as a whole number of months',
            `#${field}`
          ]
        ])
        expect($(`#${field}`).val()).toBe(typed)
        expect(patches()).toHaveLength(0)
      }
    )

    test.each(['121', '1,200', '1234567890', '9'.repeat(40)])(
      'Should refuse "%s" as over 120 months, with the API\'s words, keep it in the box, and not send it (MNT-AC-046)',
      async (typed) => {
        stubQuestionApi()

        const { response, $ } = await save(address, { [field]: typed })

        expect(response.statusCode).toBe(statusCodes.badRequest)
        expect(errorSummaryOf($)).toEqual([
          ['Review frequency must be 120 months or fewer', `#${field}`]
        ])
        expect($(`#${field}`).val()).toBe(typed)
        expect(patches()).toHaveLength(0)
      }
    )

    test.each([
      [
        '0',
        'REVIEW_FREQUENCY_TOO_LOW',
        'Review frequency must be at least 1 month'
      ],
      [
        '120',
        'REVIEW_FREQUENCY_TOO_HIGH',
        'Review frequency must be 120 months or fewer'
      ]
    ])(
      "Should show the API's refusal of %s, with its own words, on the field (MNT-AC-046)",
      async (typed, code, message) => {
        stubQuestionApi({
          overrides: {
            [`PATCH ${dataAssetPath}`]: () =>
              fieldErrorAnswer(400, code, pointer(field))
          }
        })

        const { response, $ } = await save(address, { [field]: typed })

        expect(response.statusCode).toBe(statusCodes.badRequest)
        expect(errorSummaryOf($)).toEqual([[message, `#${field}`]])
        expect($(`#${field}`).val()).toBe(typed)
        await expectNoAccessibilityViolations(response.payload)
      }
    )

    test('Should say catalogue users see the change at once on a published data asset, because the number is not material, and warn nothing', async () => {
      stubQuestionApi({ document: documentWith({}, { state: 'PUBLISHED' }) })

      const { $ } = await createBrowser(server).get(addressOf(address))

      expect(normalise($('.govuk-inset-text').text())).toBe(seenAtOnce)
      expect($('.govuk-warning-text')).toHaveLength(0)
    })

    test('Should name the number someone else saved, in months, when they changed it first (412)', async () => {
      const state = stubQuestionApi({
        document: documentWith({ [field]: 12 }),
        patch: () => apiError(412, 'REVISION_MISMATCH')
      })
      const browser = createBrowser(server)
      await browser.get(addressOf(address))
      state.document.data.attributes[field] = 1
      state.revision = 5

      const { response, $ } = await browser.post(addressOf(address), {
        revision: '3',
        [field]: '6'
      })

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(errorSummaryOf($)).toEqual([
        [`Someone else changed this to 1 month. ${checkAgain}`, `#${field}`]
      ])
      expect($(`#${field}`).val()).toBe('6')
    })
  })
})
