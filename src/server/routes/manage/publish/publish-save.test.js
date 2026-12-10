import { statusCodes } from '#/server/common/constants/status-codes.js'
import { clearReferenceDataCache } from '#/server/common/helpers/catalogue-api/reference-data.js'
import { createServer } from '#/server/server.js'
import { captureLogs, normalise } from '#/test-helpers/admin.js'
import { expectNoAccessibilityViolations } from '#/test-helpers/axe.js'
import { createBrowser } from '#/test-helpers/browser.js'
import { backendRequests } from '#/test-helpers/catalogue-api.js'
import { apiError } from '#/test-helpers/catalogue-stubs.js'
import {
  checksRefusedAnswer,
  completeDocument,
  dataAssetPath,
  draftDocument,
  identifier
} from '#/test-helpers/manage-data-asset.js'
import {
  publishableDocument,
  stubPublishApi
} from '#/test-helpers/publishing.js'
import { publishController } from './publish-controller.js'

const base = `/manage/data-assets/${identifier}`
const publishAddress = `${base}/publish`
const publishedAddress = `${base}/published`
const title = 'Example Animal Movements'
const notFoundTitle = 'Page not found'
const problemTitle = 'Sorry, there is a problem with the service'
const conflictMessage =
  'Someone else changed this data asset after you opened this page'

describe('Publishing a data asset (UI-PAGES.md section 5.10, journeys 2 and 3 criteria 12 and 13, S11 and S26)', () => {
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

  /** Opens the page, then sends the form as the browser would. */
  async function publish(fields = {}, { browser, auth } = {}) {
    const user = browser ?? createBrowser(server, auth)
    await user.get(publishAddress)
    const result = await user.post(publishAddress, { revision: '3', ...fields })
    return { ...result, browser: user }
  }

  function posts() {
    return backendRequests().filter((request) => request.method === 'POST')
  }

  function callsExceptMe() {
    return backendRequests().filter(
      (request) => new URL(request.url).pathname !== '/v1/me'
    )
  }

  function actionsOf($) {
    return $('main ul.govuk-list--bullet li')
      .toArray()
      .map((item) => [
        normalise($(item).text()),
        $(item).find('a').attr('href') ?? null
      ])
  }

  describe('Publishing (criteria 12 and 13)', () => {
    test('Should publish with the revision the page was opened at, and send to the confirmation page', async () => {
      const state = stubPublishApi({ revision: 7 })
      const browser = createBrowser(server)

      const opened = await browser.get(publishAddress)
      const { response } = await browser.post(publishAddress, {
        revision: opened.$('input[name="revision"]').attr('value')
      })

      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(response.headers.location).toBe(publishedAddress)
      expect(state.posts).toBe(1)
      expect(state.sent.ifMatch).toBe('"7"')
    })

    test('Should never send a publication state, an Acceptance Date or anything but the type (criterion 13)', async () => {
      const state = stubPublishApi()

      await publish()

      expect(state.sent.document).toEqual({ data: { type: 'publications' } })
      expect(JSON.stringify(state.sent.document)).not.toMatch(
        /publicationState|acceptanceDate|PUBLISHED/
      )
    })

    test('Should log the change history entry and the data asset by identifier only, never a title or a name', async () => {
      stubPublishApi()

      await publish()

      const saved = logs.entries.find(({ args }) =>
        JSON.stringify(args).includes('data-asset-published')
      )
      expect(saved.level).toBe('info')
      expect(saved.args[0].record).toEqual({
        type: 'dataAssetChanges',
        id: '00000000-0000-4000-8000-000000001001',
        dataAsset: identifier
      })
      expect(logs.text()).not.toContain(title)
      expect(logs.text()).not.toContain('Example Steward')
    })

    test('Should publish for an administrator who manages the data asset', async () => {
      const state = stubPublishApi({ roles: ['Administrator'] })

      const { response } = await publish()

      expect(response.headers.location).toBe(publishedAddress)
      expect(state.posts).toBe(1)
    })
  })

  describe('A publication refused after the page was shown (S26)', () => {
    const outstanding = [
      ['CATEGORY_REQUIRED', 'categories'],
      ['DATES_CONFLICT', 'acceptanceDate']
    ]

    function refuseWith(checks) {
      return (state) => {
        state.checks = checks
        return checksRefusedAnswer(checks)
      }
    }

    test('Should list the checks again, as the page does, with status 409 and no Publish button', async () => {
      const document = completeDocument({
        state: 'DRAFT',
        permissions: { canPublish: true }
      })
      delete document.data.attributes.acceptanceDate
      stubPublishApi({ document, post: refuseWith(outstanding) })

      const { response, $ } = await publish()

      expect(response.statusCode).toBe(statusCodes.conflict)
      expect($('title').text()).toContain(
        `You cannot publish ${title} yet – Livestock Data Catalogue`
      )
      expect(normalise($('h1').text())).toBe(`You cannot publish ${title} yet`)
      expect(actionsOf($)).toEqual([
        ['add at least one category', `${base}/classification/categories`],
        [
          'correct the date the data asset was created, which is after today',
          `${base}/dates/created`
        ]
      ])
      expect($('main form')).toHaveLength(0)
      expect($('main button')).toHaveLength(0)
    })

    test('Should show a check the UI does not know as its detail, with no link', async () => {
      stubPublishApi({ post: refuseWith([['A_NEW_CHECK', 'aNewMember']]) })

      const { response, $ } = await publish()

      expect(response.statusCode).toBe(statusCodes.conflict)
      expect(actionsOf($)).toEqual([['A made-up detail for aNewMember', null]])
      expect(
        logs.entries.map(({ args }) => args[0]?.publicationCheck)
      ).toContainEqual({
        code: 'A_NEW_CHECK',
        member: 'aNewMember'
      })
    })

    test('Should send the user to the page to publish from when nothing is outstanding by the time the checks are read again', async () => {
      stubPublishApi({
        post: () => checksRefusedAnswer([['CATEGORY_REQUIRED', 'categories']])
      })

      const { response } = await publish()

      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(response.headers.location).toBe(publishAddress)
    })

    test('Should have no accessibility problems', async () => {
      stubPublishApi({ post: refuseWith(outstanding) })

      const { response } = await publish()

      await expectNoAccessibilityViolations(response.payload)
    })

    test('Should keep what was published out of the session, so no confirmation follows a refusal', async () => {
      stubPublishApi({ post: refuseWith(outstanding) })

      const { browser } = await publish()
      const { response } = await browser.get(publishedAddress)

      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(response.headers.location).toBe(base)
    })
  })

  describe('Someone else changed the data asset first (412, section 3.1)', () => {
    function conflict(state) {
      state.revision = 5
      return apiError(412, 'REVISION_MISMATCH')
    }

    test('Should show the page again with the new revision, and an error that links to the button', async () => {
      stubPublishApi({ post: conflict })

      const { response, $ } = await publish()

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect($('title').text()).toContain(
        `Error: Check before you publish ${title} – Livestock Data Catalogue`
      )
      const summary = $('.govuk-error-summary')
      expect(normalise(summary.find('h2').text())).toBe('There is a problem')
      const link = summary.find('.govuk-error-summary__list a')
      expect(normalise(link.text())).toBe(conflictMessage)
      expect($(link.attr('href')).is('button')).toBe(true)
      expect($('input[name="revision"]').attr('value')).toBe('5')
      expect(normalise($('main form button').text())).toBe('Publish data asset')
    })

    test('Should list what is outstanding now when the other change left something to do', async () => {
      stubPublishApi({
        post: (state) => {
          state.checks = [['KEYWORD_REQUIRED', 'keywords']]
          return apiError(412, 'REVISION_MISMATCH')
        }
      })

      const { response, $ } = await publish()

      expect(response.statusCode).toBe(statusCodes.conflict)
      expect(actionsOf($)).toEqual([
        ['add at least one keyword', `${base}/classification/keywords`]
      ])
    })

    test('Should have no accessibility problems', async () => {
      stubPublishApi({ post: conflict })

      const { response } = await publish()

      await expectNoAccessibilityViolations(response.payload)
    })
  })

  describe('The data asset is not a draft any more (INVALID_STATE_CHANGE, section 5.18)', () => {
    function published(state) {
      state.document = completeDocument({
        state: 'PUBLISHED',
        permissions: { canPublish: false }
      })
      return apiError(409, 'INVALID_STATE_CHANGE')
    }

    test('Should say it cannot be published, what it is now and where to go, as a page and not an error', async () => {
      stubPublishApi({ post: published })

      const { response, $ } = await publish()

      expect(response.statusCode).toBe(statusCodes.conflict)
      expect($('title').text()).toContain(
        `You cannot publish ${title} – Livestock Data Catalogue`
      )
      expect(normalise($('h1').text())).toBe(`You cannot publish ${title}`)
      expect(normalise($('main p').first().text())).toBe(
        'Someone may have changed it since you opened the page. It is now Published.'
      )
      expect($('main a').last().attr('href')).toBe(base)
      expect(normalise($('main a').last().text())).toBe(`Return to ${title}`)
      expect($('.govuk-error-summary')).toHaveLength(0)
    })

    test('Should still explain when the state has no name in the list', async () => {
      stubPublishApi({
        post: published,
        overrides: {
          'GET /v1/publication-states': () => [
            JSON.stringify({ data: [], links: {} }),
            {
              status: 200,
              headers: { 'content-type': 'application/vnd.api+json' }
            }
          ]
        }
      })

      const { response, $ } = await publish()

      expect(response.statusCode).toBe(statusCodes.conflict)
      expect(normalise($('main p').first().text())).toBe(
        'Someone may have changed it since you opened the page.'
      )
    })

    test('Should have no accessibility problems', async () => {
      stubPublishApi({ post: published })

      const { response } = await publish()

      await expectNoAccessibilityViolations(response.payload)
    })
  })

  describe('When the API cannot help', () => {
    test.each([
      ['UNEXPECTED', 500],
      ['DIRECTORY_UNAVAILABLE', 503]
    ])(
      'Should say the data asset may not have been published when the API says %s',
      async (code, status) => {
        stubPublishApi({ post: () => apiError(status, code) })

        const { response, $ } = await publish()

        expect(response.statusCode).toBe(statusCodes.serviceUnavailable)
        expect(normalise($('h1').text())).toBe(problemTitle)
        expect(normalise($('main').text())).toContain(
          `Your data asset may not have been published. Return to ${title} and check it before you try again.`
        )
      }
    )

    test.each(['USE_PUBLISH', 'ACCEPTANCE_DATE_IS_SET_ON_PUBLISH'])(
      'Should show the problem page for %s, which only a defect in the UI can cause, without saying it may have been saved',
      async (code) => {
        stubPublishApi({ post: () => apiError(403, code) })

        const { response, $ } = await publish()

        expect(normalise($('h1').text())).toBe(problemTitle)
        expect(response.statusCode).toBeGreaterThanOrEqual(
          statusCodes.internalServerError
        )
        expect(normalise($('main').text())).not.toContain('may not have been')
      }
    )

    test.each([
      ['NOT_FOUND', statusCodes.notFound],
      ['FORBIDDEN', statusCodes.forbidden]
    ])(
      'Should show "Page not found" when the API says %s to the publication',
      async (code, status) => {
        stubPublishApi({ post: () => apiError(status, code) })

        const { response, $ } = await publish()

        expect(response.statusCode).toBe(statusCodes.notFound)
        expect(normalise($('h1').text())).toBe(notFoundTitle)
      }
    )

    test('Should show the problem page when what the API says is not what the UI reads', async () => {
      stubPublishApi({
        post: () => [
          JSON.stringify({ data: { type: 'dataAssets' } }),
          {
            status: 201,
            headers: { 'content-type': 'application/vnd.api+json' }
          }
        ]
      })

      const { $ } = await publish()

      expect(normalise($('h1').text())).toBe(problemTitle)
    })

    test('Should not confirm anything when it is not known to have worked', async () => {
      stubPublishApi({ post: () => apiError(500, 'UNEXPECTED') })

      const { browser } = await publish()
      const { response } = await browser.get(publishedAddress)

      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(response.headers.location).toBe(base)
    })
  })

  test("Should not treat a failure that is not the API's as a refusal, so the problem page is shown", async () => {
    const request = {
      params: { identifier },
      payload: { revision: '3' },
      catalogueApi: {
        get: async () => ({ body: publishableDocument(), revision: 3 }),
        post: async () => {
          throw new TypeError('A made-up failure')
        }
      }
    }

    await expect(publishController.handler(request, {})).rejects.toThrow(
      'A made-up failure'
    )
  })

  describe('The form (section 1)', () => {
    test.each([
      ['no revision', {}],
      ['an empty revision', { revision: '' }],
      ['a revision that is not a number', { revision: 'abc' }],
      ['a revision of 0', { revision: '0' }],
      ['a revision with a sign', { revision: '-3' }],
      ['a revision of more than 15 digits', { revision: '1'.repeat(16) }]
    ])(
      'Should refuse %s with the problem page, status 400, and send nothing to the API',
      async (_name, fields) => {
        stubPublishApi()
        const browser = createBrowser(server)
        await browser.get(publishAddress)

        const { response, $ } = await browser.post(publishAddress, fields)

        expect(response.statusCode).toBe(statusCodes.badRequest)
        expect(normalise($('h1').text())).toBe(problemTitle)
        expect(posts()).toHaveLength(0)
      }
    )

    test.each([
      ['a field the page does not have', { publicationState: 'PUBLISHED' }],
      ['an acceptance date', { acceptanceDate: '2026-01-01' }],
      ['a return address', { return: 'publish' }],
      ['a revision twice', { revision: ['3', '4'] }]
    ])(
      'Should refuse %s, send nothing to the API and log it as a security event',
      async (_name, fields) => {
        const state = stubPublishApi()

        const { response, $ } = await publish(fields)

        expect(response.statusCode).toBe(statusCodes.badRequest)
        expect(normalise($('h1').text())).toBe(problemTitle)
        expect(state.posts).toBe(0)
        expect(logs.text()).toContain('form-refused')
      }
    )

    test('Should refuse a form with no CSRF token, send nothing to the API and show the problem page', async () => {
      const state = stubPublishApi()
      const browser = createBrowser(server)
      await browser.get(publishAddress)

      const { response, $ } = await browser.post(
        publishAddress,
        { revision: '3' },
        { crumb: null }
      )

      expect(response.statusCode).toBe(statusCodes.forbidden)
      expect(normalise($('h1').text())).toBe(problemTitle)
      expect(state.posts).toBe(0)
    })

    test('Should refuse a form with a wrong CSRF token', async () => {
      const state = stubPublishApi()
      const browser = createBrowser(server)
      await browser.get(publishAddress)

      const { response } = await browser.post(
        publishAddress,
        { revision: '3' },
        { crumb: 'not-the-token' }
      )

      expect(response.statusCode).toBe(statusCodes.forbidden)
      expect(state.posts).toBe(0)
    })
  })

  describe('Who can publish it (criteria 2, 3 and 24)', () => {
    test('Should show a catalogue user "Page not found" for the POST, and send nothing', async () => {
      const state = stubPublishApi({ roles: ['CatalogueUser'] })

      const { response, $ } = await publish()

      expect(response.statusCode).toBe(statusCodes.notFound)
      expect(normalise($('h1').text())).toBe(notFoundTitle)
      expect(state.posts).toBe(0)
      expect(callsExceptMe()).toHaveLength(0)
    })

    test('Should show "Page not found" for the POST when the user does not manage the data asset, and send nothing', async () => {
      const state = stubPublishApi({
        document: draftDocument({
          permissions: { canManage: false, canPublish: false }
        })
      })
      const browser = createBrowser(server)
      await browser.get(publishAddress)

      const { response, $ } = await browser.post(publishAddress, {
        revision: '3'
      })

      expect(response.statusCode).toBe(statusCodes.notFound)
      expect(normalise($('h1').text())).toBe(notFoundTitle)
      expect(state.posts).toBe(0)
      expect(logs.text()).toContain('manage-page-refused')
    })

    test('Should show "Page not found" for the POST when the API says it is not for the user', async () => {
      const state = stubPublishApi({
        overrides: {
          [`GET ${dataAssetPath}`]: () => apiError(404, 'NOT_FOUND')
        }
      })

      const { response } = await publish()

      expect(response.statusCode).toBe(statusCodes.notFound)
      expect(state.posts).toBe(0)
    })

    test.each(['da11111', 'DA1111', 'DA1111I', '%2e%2e'])(
      'Should show "Page not found" for a POST to the identifier %s, with no call to the API',
      async (bad) => {
        const state = stubPublishApi()
        const browser = createBrowser(server)
        await browser.get(publishAddress)
        const callsBefore = callsExceptMe().length

        const { response } = await browser.post(
          `/manage/data-assets/${bad}/publish`,
          { revision: '3' }
        )

        expect(response.statusCode).toBe(statusCodes.notFound)
        expect(state.posts).toBe(0)
        expect(callsExceptMe()).toHaveLength(callsBefore)
      }
    )

    test('Should say the answer was not saved to someone who is not signed in, and send nothing', async () => {
      const state = stubPublishApi()
      const browser = createBrowser(server, null)

      const { response, $ } = await browser.post(publishAddress, {
        revision: '3'
      })

      expect(response.statusCode).toBe(statusCodes.unauthorized)
      expect($('main h1 + p').text()).toContain('We did not save your answer.')
      expect(state.posts).toBe(0)
    })

    test('Should read the data asset to check who may publish it before it publishes', async () => {
      stubPublishApi()

      await publish()

      const paths = callsExceptMe().map(
        (request) => `${request.method} ${new URL(request.url).pathname}`
      )
      const post = paths.indexOf(`POST ${dataAssetPath}/publications`)
      expect(post).toBeGreaterThan(-1)
      expect(paths.slice(0, post)).toContain(`GET ${dataAssetPath}`)
    })
  })
})
