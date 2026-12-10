import { statusCodes } from '#/server/common/constants/status-codes.js'
import { clearReferenceDataCache } from '#/server/common/helpers/catalogue-api/reference-data.js'
import { todayInLondon } from '#/server/common/helpers/london-date.js'
import { createServer } from '#/server/server.js'
import { captureLogs, normalise } from '#/test-helpers/admin.js'
import {
  base,
  peoplePath,
  people,
  reviewAddress,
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
 * Recording a review (UI-PAGES.md section 5.13, journeys 2 and 3 criteria 15 and
 * 19, MNT-AC-011): when it was reviewed, who reviewed it, when the next review is
 * due and who approved it. How every question page saves and fails is in
 * question-pages.test.js.
 */

const title = 'Example Animal Movements'
const seenAtOnce =
  'Catalogue users will see this change as soon as you save it.'
const checkAgain = 'Check your answer, then save it again'
const reviewerMessage = 'Select who reviewed it'
const approverMessage = 'Select who approved it, or select Nobody'
const nobody = 'none'

describe('Record a review (UI-PAGES.md section 5.13)', () => {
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

  function documentIn(state, permissions = {}) {
    return completeDocument({ state, permissions })
  }

  /** A complete form: reviewed on 4 March 2027, next due in a year */
  const form = (extra = {}) => ({
    ...dateBoxes('lastReviewedDate', '4', '3', '2027'),
    lastReviewedBy: people.first,
    ...dateBoxes('nextReviewDate', '4', '3', '2028'),
    approvedBy: people.second,
    ...extra
  })

  async function save(fields, { auth, browser } = {}) {
    const user =
      browser ??
      (auth === undefined ? createBrowser(server) : createBrowser(server, auth))
    await user.get(reviewAddress)
    return user.post(reviewAddress, { revision: '3', ...fields })
  }

  const patches = () =>
    backendRequests().filter((request) => request.method === 'PATCH')

  const callsExceptMe = () =>
    backendRequests().filter(
      (request) => new URL(request.url).pathname !== '/v1/me'
    )

  function errorSummaryOf($) {
    return $('.govuk-error-summary__list a')
      .toArray()
      .map((link) => [normalise($(link).text()), $(link).attr('href')])
  }

  function boxesOf($, id) {
    return ['day', 'month', 'year'].map(
      (part) => $(`#${id}-${part}`).val() ?? ''
    )
  }

  describe('The page', () => {
    test('Should ask the 4 questions on a page of its own, with the data asset as the caption and no other heading', async () => {
      stubActionsApi()

      const { response, $ } = await createBrowser(server).get(reviewAddress)

      expect(response.statusCode).toBe(statusCodes.ok)
      expect($('title').text()).toContain(
        'Record a review – Livestock Data Catalogue'
      )
      expect($('h1')).toHaveLength(1)
      expect(normalise($('h1').text())).toBe('Record a review')
      expect(normalise($('.govuk-caption-l').text())).toBe(title)
      expect($('.govuk-back-link').attr('href')).toBe(`${base}/review`)
      expect(
        $('legend')
          .toArray()
          .map((legend) => normalise($(legend).text()))
      ).toEqual([
        'When was it reviewed?',
        'Who reviewed it?',
        'When is the next review due?',
        'Who approved it? (optional)'
      ])
      expect(normalise($('main button.govuk-button').text())).toBe(
        'Save and continue'
      )
      await expectNoAccessibilityViolations(response.payload)
    })

    test('Should fill in the date it was reviewed with today, and leave the next review date and the reviewer blank', async () => {
      stubActionsApi()
      const [year, month, day] = todayInLondon().split('-').map(Number)

      const { $ } = await createBrowser(server).get(reviewAddress)

      expect(boxesOf($, 'lastReviewedDate')).toEqual([
        String(day),
        String(month),
        String(year)
      ])
      expect(boxesOf($, 'nextReviewDate')).toEqual(['', '', ''])
      expect($('input[name="lastReviewedBy"]:checked')).toHaveLength(0)
    })

    test('Should show none of the last review, even when there is one', async () => {
      const document = documentIn('DRAFT')
      document.data.attributes.lastReviewedDate = '2025-01-02'
      document.data.attributes.nextReviewDate = '2026-01-02'
      stubActionsApi({ document })

      const { $ } = await createBrowser(server).get(reviewAddress)

      expect(boxesOf($, 'lastReviewedDate')).not.toEqual(['2', '1', '2025'])
      expect(boxesOf($, 'nextReviewDate')).toEqual(['', '', ''])
    })

    test('Should offer every registered person to review and approve, by name, with their organisation and email address as the hint', async () => {
      stubActionsApi()

      const { $ } = await createBrowser(server).get(reviewAddress)

      // Sorted by name: Example Approver, then Example Reviewer
      expect(
        $('input[name="lastReviewedBy"]')
          .toArray()
          .map((input) => $(input).attr('value'))
      ).toEqual([people.second, people.first])
      expect(
        normalise(
          $(`input[name="lastReviewedBy"][value="${people.first}"]`)
            .closest('.govuk-radios__item')
            .find('.govuk-hint')
            .text()
        )
      ).toBe('Example Agency, example.person@example.gov.uk')
      expect(
        $('input[name="approvedBy"]')
          .toArray()
          .map((input) => $(input).attr('value'))
      ).toEqual([people.second, people.first, nobody])
    })

    test('Should give the approver an "or" divider and "Nobody", which is chosen until the user chooses someone', async () => {
      stubActionsApi()

      const { $ } = await createBrowser(server).get(reviewAddress)

      const approver = $('input[name="approvedBy"]').first().closest('fieldset')
      expect(normalise(approver.find('.govuk-radios__divider').text())).toBe(
        'or'
      )
      expect(
        normalise(approver.find('input[value="none"]').siblings('label').text())
      ).toBe('Nobody')
      expect(approver.find('input:checked').attr('value')).toBe(nobody)
    })

    test('Should not offer a person the API did not list', async () => {
      stubActionsApi()

      const { response, $ } = await save(
        form({ lastReviewedBy: '00000000-0000-4000-8000-0000000007ff' })
      )

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(errorSummaryOf($)).toEqual([[reviewerMessage, '#lastReviewedBy']])
      expect(patches()).toHaveLength(0)
    })

    test('Should say catalogue users see the change at once on a published data asset, because a review is not a material change (Q41)', async () => {
      stubActionsApi({ document: documentIn('PUBLISHED') })

      const { $ } = await createBrowser(server).get(reviewAddress)

      expect(normalise($('.govuk-inset-text').text())).toBe(seenAtOnce)
      expect($('.govuk-warning-text')).toHaveLength(0)
    })

    test('Should say the same on a deprecated data asset, which can still be changed, and nothing on a draft', async () => {
      stubActionsApi({ document: documentIn('DEPRECATED') })
      const deprecated = await createBrowser(server).get(reviewAddress)

      stubActionsApi({ document: documentIn('DRAFT') })
      const draft = await createBrowser(server).get(reviewAddress)

      expect(normalise(deprecated.$('.govuk-inset-text').text())).toBe(
        seenAtOnce
      )
      expect(draft.$('.govuk-inset-text')).toHaveLength(0)
      expect(draft.$('.govuk-warning-text')).toHaveLength(0)
    })

    test('Should show "Page not found" for a retired data asset, which cannot be changed', async () => {
      stubActionsApi({ document: documentIn('RETIRED') })

      const { response, $ } = await createBrowser(server).get(reviewAddress)

      expect(response.statusCode).toBe(statusCodes.notFound)
      expect(normalise($('h1').text())).toBe('Page not found')
    })
  })

  describe('Saving a review (criterion 19)', () => {
    test('Should save the 4 answers in one change, with the revision the page was opened at, and return to the Review summary', async () => {
      const state = stubActionsApi({ revision: 5 })
      const browser = createBrowser(server)
      const opened = await browser.get(reviewAddress)

      const { response } = await browser.post(reviewAddress, {
        revision: opened.$('input[name="revision"]').attr('value'),
        ...form()
      })

      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(response.headers.location).toBe(`${base}/review`)
      expect(state.requests).toHaveLength(1)
      expect(state.requests[0].ifMatch).toBe('"5"')
      expect(state.requests[0].document).toEqual({
        data: {
          type: 'dataAssets',
          id: identifier,
          attributes: {
            lastReviewedDate: '2027-03-04',
            nextReviewDate: '2028-03-04'
          },
          relationships: {
            lastReviewedBy: { data: { type: 'people', id: people.first } },
            approvedBy: { data: { type: 'people', id: people.second } }
          }
        }
      })
    })

    test('Should remove the approver when the user chooses Nobody, which the form starts with', async () => {
      const state = stubActionsApi()

      await save(form({ approvedBy: nobody }))

      expect(state.requests[0].document.data.relationships.approvedBy).toEqual({
        data: null
      })
    })

    test('Should accept a month typed as a name, as every date does', async () => {
      const state = stubActionsApi()

      await save(form(dateBoxes('nextReviewDate', '4', 'March', '2028')))

      expect(state.requests[0].document.data.attributes.nextReviewDate).toBe(
        '2028-03-04'
      )
    })

    test('Should never send a publication state or anything the page does not ask', async () => {
      const state = stubActionsApi({ document: documentIn('PUBLISHED') })

      await save(form())

      expect(Object.keys(state.requests[0].document.data).sort()).toEqual([
        'attributes',
        'id',
        'relationships',
        'type'
      ])
      expect(JSON.stringify(state.requests[0].document)).not.toMatch(
        /publicationState|PUBLISHED/
      )
    })

    test('Should log the data asset by identifier only, never a name or a date', async () => {
      stubActionsApi()

      await save(form())

      const saved = logs.entries.find(({ args }) =>
        JSON.stringify(args).includes('review-recorded')
      )
      expect(saved.level).toBe('info')
      expect(saved.args[0].record).toMatchObject({ dataAsset: identifier })
      expect(logs.text()).not.toContain('Example Reviewer')
      expect(logs.text()).not.toContain('2027-03-04')
      expect(logs.text()).not.toContain(title)
    })

    test('Should show the "draft again" banner once, on the Review summary, when the API says the review sent it back to Draft', async () => {
      stubActionsApi({
        document: documentIn('PUBLISHED'),
        returnedToDraft: true
      })
      const browser = createBrowser(server)
      await browser.get(reviewAddress)
      const saved = await browser.post(reviewAddress, {
        revision: '3',
        ...form()
      })

      const summary = await browser.get(saved.response.headers.location)
      const again = await browser.get(saved.response.headers.location)

      expect(
        normalise(summary.$('.govuk-notification-banner').text())
      ).toContain(
        `${title} is a draft again. Catalogue users cannot see it until you publish it again.`
      )
      expect(again.$('.govuk-notification-banner')).toHaveLength(0)
    })

    test('Should show no banner when the review leaves a published data asset published', async () => {
      stubActionsApi({ document: documentIn('PUBLISHED') })
      const browser = createBrowser(server)
      await browser.get(reviewAddress)
      const saved = await browser.post(reviewAddress, {
        revision: '3',
        ...form()
      })

      const summary = await browser.get(saved.response.headers.location)

      expect(summary.$('.govuk-notification-banner')).toHaveLength(0)
    })
  })

  describe('Mistakes', () => {
    test.each([
      [
        'no date it was reviewed',
        dateBoxes('lastReviewedDate', '', '', ''),
        'Enter the date it was reviewed',
        '#lastReviewedDate-day'
      ],
      [
        'no reviewer',
        { lastReviewedBy: '' },
        reviewerMessage,
        '#lastReviewedBy'
      ],
      [
        'no next review date',
        dateBoxes('nextReviewDate', '', '', ''),
        'Enter the date the next review is due',
        '#nextReviewDate-day'
      ],
      [
        'a date it was reviewed that is not real',
        dateBoxes('lastReviewedDate', '31', '2', '2027'),
        'The date it was reviewed must be a real date',
        '#lastReviewedDate-day'
      ],
      [
        'a next review date with no month',
        dateBoxes('nextReviewDate', '4', '', '2028'),
        'The date the next review is due must include a month',
        '#nextReviewDate-month'
      ]
    ])(
      'Should refuse %s with an error on the field and a summary, and send nothing',
      async (_name, fields, message, href) => {
        stubActionsApi()

        const { response, $ } = await save(form(fields))

        expect(response.statusCode).toBe(statusCodes.badRequest)
        expect($('title').text()).toContain(
          'Error: Record a review – Livestock Data Catalogue'
        )
        expect(errorSummaryOf($)).toEqual([[message, href]])
        expect($('main .govuk-error-message')).toHaveLength(1)
        expect(patches()).toHaveLength(0)
      }
    )

    test('Should say every mistake at once, in the order of the page, and keep what was typed', async () => {
      stubActionsApi()

      const { $ } = await save(
        form({
          ...dateBoxes('lastReviewedDate', '', '', ''),
          lastReviewedBy: '',
          ...dateBoxes('nextReviewDate', '9', '9', '2030')
        })
      )

      expect(errorSummaryOf($).map(([message]) => message)).toEqual([
        'Enter the date it was reviewed',
        reviewerMessage
      ])
      expect(boxesOf($, 'nextReviewDate')).toEqual(['9', '9', '2030'])
      expect($('input[name="approvedBy"]:checked').attr('value')).toBe(
        people.second
      )
    })

    test('Should say a next review date before the review is out of order, as the API says it', async () => {
      stubActionsApi({
        answer: () =>
          fieldErrorAnswer(422, 'DATE_ORDER', '/data/attributes/nextReviewDate')
      })

      const { response, $ } = await save(form())

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(errorSummaryOf($)).toEqual([
        [
          'The next review date must be the same as or after the date it was reviewed',
          '#nextReviewDate-day'
        ]
      ])
    })

    test.each([
      ['lastReviewedBy', reviewerMessage],
      ['approvedBy', approverMessage]
    ])(
      'Should say who to choose when the API does not know the person for %s',
      async (member, message) => {
        stubActionsApi({
          answer: () =>
            fieldErrorAnswer(
              404,
              'CHOOSE_REGISTERED_PERSON',
              `/data/relationships/${member}`
            )
        })

        const { response, $ } = await save(form())

        expect(response.statusCode).toBe(statusCodes.badRequest)
        expect(errorSummaryOf($)).toEqual([[message, `#${member}`]])
      }
    )

    test("Should show the page again with the user's own answers, and say who changed it, when someone else changed the data asset first (412)", async () => {
      stubActionsApi({
        answer: () => apiError(412, 'REVISION_MISMATCH')
      })

      const { response, $ } = await save(form())

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(normalise($('.govuk-error-summary__title').text())).toBe(
        'Someone else changed this data asset after you opened this page'
      )
      expect(errorSummaryOf($)).toEqual([[checkAgain, '#lastReviewedDate-day']])
      expect(boxesOf($, 'nextReviewDate')).toEqual(['4', '3', '2028'])
      expect($('input[name="revision"]').attr('value')).toBe('3')
    })

    test('Should say the data asset was retired when it was retired after the page was opened', async () => {
      stubActionsApi({
        answer: () => fieldErrorAnswer(409, 'RETIRED_IS_READ_ONLY')
      })

      const { response, $ } = await save(form())

      expect(response.statusCode).toBe(statusCodes.conflict)
      expect(normalise($('h1').text())).toBe(`You cannot change ${title}`)
      expect($('.govuk-error-summary')).toHaveLength(0)
    })

    test('Should say the answer may not have been saved when the API did not answer', async () => {
      stubActionsApi({ answer: () => apiError(503, 'UNEXPECTED') })

      const { response, $ } = await save(form())

      expect(response.statusCode).toBe(statusCodes.serviceUnavailable)
      expect(normalise($('main').text())).toContain(
        `Your answer may not have been saved. Return to ${title} and check it before you try again.`
      )
    })

    test('Should show the problem page when the people cannot be read', async () => {
      stubActionsApi({
        overrides: { [`GET ${peoplePath}`]: () => apiError(503, 'UNEXPECTED') }
      })

      const { response, $ } = await createBrowser(server).get(reviewAddress)

      expect(response.statusCode).toBe(statusCodes.serviceUnavailable)
      expect(normalise($('h1').text())).toBe(
        'Sorry, there is a problem with the service'
      )
    })
  })

  describe('Who can use it', () => {
    test('Should show a catalogue user "Page not found" on GET and POST, and read nothing', async () => {
      stubActionsApi({ roles: ['CatalogueUser'] })
      const browser = createBrowser(server)

      const get = await browser.get(reviewAddress)
      const post = await browser.post(reviewAddress, {
        revision: '3',
        ...form()
      })

      expect(get.response.statusCode).toBe(statusCodes.notFound)
      expect(normalise(get.$('h1').text())).toBe('Page not found')
      expect(post.response.statusCode).toBe(statusCodes.notFound)
      expect(callsExceptMe()).toHaveLength(0)
    })

    test('Should show "Page not found" on GET and POST for a data asset the user does not manage', async () => {
      stubActionsApi({
        document: documentIn('PUBLISHED', { canManage: false })
      })
      const browser = createBrowser(server)

      const get = await browser.get(reviewAddress)
      const post = await browser.post(reviewAddress, {
        revision: '3',
        ...form()
      })

      expect(get.response.statusCode).toBe(statusCodes.notFound)
      expect(post.response.statusCode).toBe(statusCodes.notFound)
      expect(patches()).toHaveLength(0)
      expect(logs.text()).toContain('manage-page-refused')
    })

    test.each([
      ['NOT_FOUND', statusCodes.notFound],
      ['FORBIDDEN', statusCodes.forbidden]
    ])(
      'Should show "Page not found" when the API says %s',
      async (code, status) => {
        stubActionsApi({
          overrides: {
            [`GET ${dataAssetPath}`]: () => apiError(status, code)
          }
        })

        const { response } = await createBrowser(server).get(reviewAddress)

        expect(response.statusCode).toBe(statusCodes.notFound)
      }
    )

    test('Should let an administrator who manages the data asset use it', async () => {
      const state = stubActionsApi({ roles: ['Administrator'] })

      const { response } = await save(form())

      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(state.requests).toHaveLength(1)
    })

    test('Should send someone who is not signed in to sign in on GET, and say the answer was not saved on POST', async () => {
      stubActionsApi()
      const browser = createBrowser(server, null)

      const get = await browser.get(reviewAddress)
      const post = await browser.post(reviewAddress, {})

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
      stubActionsApi()
      const browser = createBrowser(server)
      await browser.get(reviewAddress)

      const { response } = await browser.post(
        reviewAddress,
        { revision: '3', ...form() },
        { crumb: null }
      )

      expect(response.statusCode).toBe(statusCodes.forbidden)
      expect(patches()).toHaveLength(0)
    })

    test('Should refuse a form with a field the page does not have, and send nothing', async () => {
      stubActionsApi()

      const { response } = await save(form({ publicationState: 'PUBLISHED' }))

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(logs.text()).toContain('form-refused')
      expect(patches()).toHaveLength(0)
    })

    test.each(['da11111', 'DA1111', 'DA1111I'])(
      'Should show "Page not found" for the identifier %s, with no call to the API',
      async (bad) => {
        stubActionsApi()

        const { response } = await createBrowser(server).get(
          `/manage/data-assets/${bad}/review/record`
        )

        expect(response.statusCode).toBe(statusCodes.notFound)
        expect(callsExceptMe()).toHaveLength(0)
      }
    )
  })
})
