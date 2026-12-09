import { statusCodes } from '#/server/common/constants/status-codes.js'
import { clearReferenceDataCache } from '#/server/common/helpers/catalogue-api/reference-data.js'
import { createServer } from '#/server/server.js'
import { captureLogs, normalise } from '#/test-helpers/admin.js'
import {
  base,
  refusalAnswer,
  retireAddress,
  retirementsPath,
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
import { fieldErrorAnswer } from '#/test-helpers/records.js'
import { dateBoxes } from '#/test-helpers/responsibility.js'

/**
 * Retiring a data asset (UI-PAGES.md section 5.15, journeys 2 and 3 criteria 14
 * and 21, MNT-AC-009, and the design review's interim decisions 5 and 7): the
 * warning, an optional date the data was deleted for a published or deprecated
 * one, and the warning button that names the action.
 */

const title = 'Example Animal Movements'
const dateQuestion = 'When was the data deleted? (optional)'

describe('Retire a data asset (UI-PAGES.md section 5.15)', () => {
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

  /** A data asset in a state the user may retire */
  const document = (state, permissions = { canRetire: true }) =>
    completeDocument({ state, permissions })

  async function retire(fields = {}, { browser } = {}) {
    const user = browser ?? createBrowser(server)
    await user.get(retireAddress)
    return user.post(retireAddress, { revision: '3', ...fields })
  }

  const callsExceptMe = () =>
    backendRequests().filter(
      (request) => new URL(request.url).pathname !== '/v1/me'
    )

  function errorSummaryOf($) {
    return $('.govuk-error-summary__list a')
      .toArray()
      .map((link) => [normalise($(link).text()), $(link).attr('href')])
  }

  describe('The page', () => {
    test.each(['PUBLISHED', 'DEPRECATED'])(
      'Should warn, ask for the date the data was deleted, and have the warning button, for a %s data asset (criterion 21)',
      async (state) => {
        stubActionsApi({ document: document(state) })

        const { response, $ } = await createBrowser(server).get(retireAddress)

        expect(response.statusCode).toBe(statusCodes.ok)
        expect($('title').text()).toContain(
          `Retire ${title} – Livestock Data Catalogue`
        )
        expect($('h1')).toHaveLength(1)
        expect(normalise($('h1').text())).toBe(`Retire ${title}`)
        expect(normalise($('.govuk-warning-text').text())).toContain(
          'Catalogue users will no longer be able to find or see this data asset. You cannot publish it again.'
        )
        expect(normalise($('legend').text())).toBe(dateQuestion)
        expect($('legend h1')).toHaveLength(0)
        expect(normalise($('.govuk-hint').text())).toBe(
          'Leave this blank if the data has not been deleted – for example, 27 3 2024'
        )
        expect($('.govuk-date-input input')).toHaveLength(3)
        const button = $('main form[method="post"] button')
        expect(normalise(button.text())).toBe('Retire data asset')
        expect(button.hasClass('govuk-button--warning')).toBe(true)
        expect($('.govuk-back-link').attr('href')).toBe(base)
        expect($('.govuk-inset-text')).toHaveLength(0)
        await expectNoAccessibilityViolations(response.payload)
      }
    )

    test('Should ask only for the date, with no Yes and No radios that reveal it, as the Radios guidance says', async () => {
      stubActionsApi({ document: document('PUBLISHED') })

      const { $ } = await createBrowser(server).get(retireAddress)

      expect($('input[type="radio"]')).toHaveLength(0)
      expect($('.govuk-radios__conditional')).toHaveLength(0)
    })

    test('Should ask for no deletion date for a draft, which has no data to have deleted (criterion 14)', async () => {
      stubActionsApi({ document: document('DRAFT') })

      const { response, $ } = await createBrowser(server).get(retireAddress)

      expect(response.statusCode).toBe(statusCodes.ok)
      expect(normalise($('h1').text())).toBe(`Retire ${title}`)
      expect($('.govuk-date-input')).toHaveLength(0)
      expect($('legend')).toHaveLength(0)
      expect(normalise($('main form[method="post"] button').text())).toBe(
        'Retire data asset'
      )
      await expectNoAccessibilityViolations(response.payload)
    })

    test('Should say nothing about what saving does to a published data asset, because the warning says it', async () => {
      stubActionsApi({ document: document('PUBLISHED') })

      const { $ } = await createBrowser(server).get(retireAddress)

      expect($('.govuk-warning-text')).toHaveLength(1)
      expect(normalise($('main').text())).not.toContain(
        'Catalogue users will see this change as soon as you save it.'
      )
    })
  })

  describe('Retiring (criteria 14 and 21)', () => {
    test('Should retire with the date the data was deleted, with the revision the page was opened at, and go to the outcome page', async () => {
      const state = stubActionsApi({
        document: document('PUBLISHED'),
        revision: 8
      })
      const browser = createBrowser(server)
      const opened = await browser.get(retireAddress)

      const { response } = await browser.post(retireAddress, {
        revision: opened.$('input[name="revision"]').attr('value'),
        ...dateBoxes('deletionDate', '31', '3', '2027')
      })

      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(response.headers.location).toBe(`${base}/retired`)
      expect(state.requests).toEqual([
        {
          method: 'POST',
          path: retirementsPath,
          ifMatch: '"8"',
          document: {
            data: {
              type: 'retirements',
              attributes: { deletionDate: '2027-03-31' }
            }
          }
        }
      ])
    })

    test('Should retire a deprecated data asset with no date, sending no date at all', async () => {
      const state = stubActionsApi({ document: document('DEPRECATED') })

      const { response } = await retire(dateBoxes('deletionDate', '', '', ''))

      expect(response.headers.location).toBe(`${base}/retired`)
      expect(state.requests[0].document).toEqual({
        data: { type: 'retirements' }
      })
    })

    test('Should retire a draft with no checks, sending nothing but the type, and ignore a date a changed form sent', async () => {
      const state = stubActionsApi({ document: document('DRAFT') })

      const { response } = await retire(
        dateBoxes('deletionDate', '31', '3', '2027')
      )

      expect(response.headers.location).toBe(`${base}/retired`)
      expect(state.requests[0].document).toEqual({
        data: { type: 'retirements' }
      })
      expect(
        backendRequests().filter((request) =>
          request.url.includes('publication-checks')
        )
      ).toHaveLength(0)
    })

    test('Should never send a publication state or anything the page does not ask', async () => {
      const state = stubActionsApi({ document: document('PUBLISHED') })

      await retire(dateBoxes('deletionDate', '31', '3', '2027'))

      expect(JSON.stringify(state.requests[0].document)).not.toMatch(
        /publicationState|RETIRED/
      )
    })

    test('Should log the change history entry and the data asset by identifier only', async () => {
      stubActionsApi({ document: document('PUBLISHED') })

      await retire(dateBoxes('deletionDate', '31', '3', '2027'))

      const saved = logs.entries.find(({ args }) =>
        JSON.stringify(args).includes('data-asset-retired')
      )
      expect(saved.level).toBe('info')
      expect(saved.args[0].record).toEqual({
        type: 'dataAssetChanges',
        id: '00000000-0000-4000-8000-000000000901',
        dataAsset: identifier
      })
      expect(logs.text()).not.toContain(title)
      expect(logs.text()).not.toContain('2027-03-31')
    })
  })

  describe('Mistakes and refusals', () => {
    test.each([
      [
        'a date that is not real',
        dateBoxes('deletionDate', '31', '2', '2027'),
        'The date the data was deleted must be a real date'
      ],
      [
        'a date with no month',
        dateBoxes('deletionDate', '4', '', '2027'),
        'The date the data was deleted must include a month'
      ],
      [
        'a date with no year',
        dateBoxes('deletionDate', '4', '3', ''),
        'The date the data was deleted must include a year'
      ]
    ])(
      'Should refuse %s with an error on the date and in the summary, keep what was typed, and send nothing',
      async (_name, fields, message) => {
        const state = stubActionsApi({ document: document('PUBLISHED') })

        const { response, $ } = await retire(fields)

        expect(response.statusCode).toBe(statusCodes.badRequest)
        expect($('title').text()).toContain(`Error: Retire ${title}`)
        expect(errorSummaryOf($)).toEqual([
          [message, expect.stringMatching(/^#deletionDate-/)]
        ])
        expect($('#deletionDate-year').attr('value') ?? '').toBe(
          fields['deletionDate-year']
        )
        expect(state.requests).toHaveLength(0)
        await expectNoAccessibilityViolations(response.payload)
      }
    )

    test('Should say the date is not real when the API says so', async () => {
      stubActionsApi({
        document: document('PUBLISHED'),
        answer: () =>
          fieldErrorAnswer(
            400,
            'NOT_A_REAL_DATE',
            '/data/attributes/deletionDate'
          )
      })

      const { response, $ } = await retire(
        dateBoxes('deletionDate', '31', '3', '2027')
      )

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(errorSummaryOf($).map(([message]) => message)).toEqual([
        'The date the data was deleted must be a real date'
      ])
    })

    test('Should show a page, not an error message, when someone else changed its state first, and say what it is now', async () => {
      const state = stubActionsApi({
        document: document('PUBLISHED'),
        answer: (_request, current) => {
          current.document = completeDocument({ state: 'DRAFT' })
          return refusalAnswer(409, 'INVALID_STATE_CHANGE')
        }
      })

      const { response, $ } = await retire(
        dateBoxes('deletionDate', '', '', '')
      )

      expect(response.statusCode).toBe(statusCodes.conflict)
      expect($('title').text()).toContain(`You cannot retire ${title}`)
      expect(normalise($('h1').text())).toBe(`You cannot retire ${title}`)
      expect(normalise($('main').text())).toContain(
        'Someone may have changed it since you opened the page. It is now Draft.'
      )
      expect($('main a:contains("Return to")').attr('href')).toBe(base)
      expect($('.govuk-error-summary')).toHaveLength(0)
      expect(state.requests).toHaveLength(1)
      await expectNoAccessibilityViolations(response.payload)
    })

    test('Should show a page, never the form again, and say what it is now, when someone else changed it first (412)', async () => {
      stubActionsApi({
        document: document('PUBLISHED'),
        answer: (_request, current) => {
          current.document = completeDocument({ state: 'RETIRED' })
          return apiError(412, 'REVISION_MISMATCH')
        }
      })

      const { response, $ } = await retire(
        dateBoxes('deletionDate', '31', '3', '2027')
      )

      expect(response.statusCode).toBe(statusCodes.conflict)
      expect($('title').text()).toContain(`You cannot retire ${title}`)
      expect(normalise($('h1').text())).toBe(`You cannot retire ${title}`)
      expect(normalise($('main').text())).toContain(
        'Someone may have changed it since you opened the page. It is now Retired.'
      )
      expect($('main a:contains("Return to")').attr('href')).toBe(base)
      expect($('main form')).toHaveLength(0)
      expect($('.govuk-error-summary')).toHaveLength(0)
      await expectNoAccessibilityViolations(response.payload)
    })

    test('Should say the answer may not have been saved when the API did not answer', async () => {
      stubActionsApi({
        document: document('PUBLISHED'),
        answer: () => apiError(503, 'UNEXPECTED')
      })

      const { response, $ } = await retire()

      expect(response.statusCode).toBe(statusCodes.serviceUnavailable)
      expect(normalise($('main').text())).toContain(
        `Your answer may not have been saved. Return to ${title} and check it before you try again.`
      )
    })
  })

  describe('Who can use it', () => {
    test('Should show "Page not found" when the user may not retire it, though they manage it', async () => {
      stubActionsApi({ document: document('PUBLISHED', { canRetire: false }) })

      const { response, $ } = await createBrowser(server).get(retireAddress)

      expect(response.statusCode).toBe(statusCodes.notFound)
      expect(normalise($('h1').text())).toBe('Page not found')
    })

    test('Should show "Page not found" for a retired data asset when the page is opened', async () => {
      stubActionsApi({ document: completeDocument({ state: 'RETIRED' }) })

      const { response } = await createBrowser(server).get(retireAddress)

      expect(response.statusCode).toBe(statusCodes.notFound)
    })

    test('Should say a data asset retired meanwhile cannot be changed, on a save', async () => {
      const state = stubActionsApi({
        document: completeDocument({ state: 'RETIRED' })
      })
      const browser = createBrowser(server)
      await browser.get(base)

      const { response, $ } = await browser.post(retireAddress, {
        revision: '3'
      })

      expect(response.statusCode).toBe(statusCodes.conflict)
      expect(normalise($('h1').text())).toBe(`You cannot change ${title}`)
      expect(state.requests).toHaveLength(0)
    })

    test('Should show a catalogue user "Page not found" on GET and POST, and read nothing', async () => {
      stubActionsApi({
        roles: ['CatalogueUser'],
        document: document('PUBLISHED')
      })
      const browser = createBrowser(server)

      const get = await browser.get(retireAddress)
      const post = await browser.post(retireAddress, { revision: '3' })

      expect(get.response.statusCode).toBe(statusCodes.notFound)
      expect(post.response.statusCode).toBe(statusCodes.notFound)
      expect(callsExceptMe()).toHaveLength(0)
    })

    test('Should show "Page not found" on GET and POST for a data asset the user does not manage', async () => {
      const state = stubActionsApi({
        document: document('PUBLISHED', { canManage: false, canRetire: true })
      })
      const browser = createBrowser(server)

      const get = await browser.get(retireAddress)
      const post = await browser.post(retireAddress, { revision: '3' })

      expect(get.response.statusCode).toBe(statusCodes.notFound)
      expect(post.response.statusCode).toBe(statusCodes.notFound)
      expect(state.requests).toHaveLength(0)
      expect(logs.text()).toContain('manage-page-refused')
    })

    test.each([
      ['NOT_FOUND', statusCodes.notFound],
      ['FORBIDDEN', statusCodes.forbidden]
    ])(
      'Should show "Page not found" when the API says %s',
      async (code, status) => {
        stubActionsApi({
          overrides: { [`GET ${dataAssetPath}`]: () => apiError(status, code) }
        })

        const { response } = await createBrowser(server).get(retireAddress)

        expect(response.statusCode).toBe(statusCodes.notFound)
      }
    )

    test('Should let an administrator who manages the data asset retire it', async () => {
      const state = stubActionsApi({
        roles: ['Administrator'],
        document: document('PUBLISHED')
      })

      const { response } = await retire()

      expect(response.headers.location).toBe(`${base}/retired`)
      expect(state.requests).toHaveLength(1)
    })

    test('Should send someone who is not signed in to sign in on GET, and say the answer was not saved on POST', async () => {
      stubActionsApi({ document: document('PUBLISHED') })
      const browser = createBrowser(server, null)

      const get = await browser.get(retireAddress)
      const post = await browser.post(retireAddress, {})

      expect([statusCodes.found, statusCodes.seeOther]).toContain(
        get.response.statusCode
      )
      expect(get.response.headers.location).toContain('/auth/sign-in')
      expect(post.response.statusCode).toBe(statusCodes.unauthorized)
      expect(post.$('main h1 + p').text()).toContain(
        'We did not save your answer.'
      )
      expect(callsExceptMe()).toHaveLength(0)
    })

    test('Should refuse a POST with no CSRF token, and send nothing', async () => {
      const state = stubActionsApi({ document: document('PUBLISHED') })
      const browser = createBrowser(server)
      await browser.get(retireAddress)

      const { response } = await browser.post(
        retireAddress,
        { revision: '3' },
        { crumb: null }
      )

      expect(response.statusCode).toBe(statusCodes.forbidden)
      expect(state.requests).toHaveLength(0)
    })

    test('Should refuse a form with a field the page does not have, and send nothing', async () => {
      const state = stubActionsApi({ document: document('PUBLISHED') })

      const { response } = await retire({ publicationState: 'DRAFT' })

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(logs.text()).toContain('form-refused')
      expect(state.requests).toHaveLength(0)
    })
  })
})
