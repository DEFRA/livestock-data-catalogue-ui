import { statusCodes } from '#/server/common/constants/status-codes.js'
import { clearReferenceDataCache } from '#/server/common/helpers/catalogue-api/reference-data.js'
import { createServer } from '#/server/server.js'
import { captureLogs, normalise } from '#/test-helpers/admin.js'
import { createBrowser } from '#/test-helpers/browser.js'
import { backendRequests, stubBackend } from '#/test-helpers/catalogue-api.js'
import {
  checksAnswer,
  checksPath,
  completeDocument,
  dataAssetAnswer,
  dataAssetPath,
  identifier
} from '#/test-helpers/manage-data-asset.js'
import { manageHandlers } from '#/test-helpers/manage.js'
import { listAnswer } from '#/test-helpers/records.js'

const base = `/manage/data-assets/${identifier}`
const manageGets = [
  '/manage/data-assets',
  '/manage/data-assets/create',
  base,
  `${base}/preview`,
  `${base}/about`,
  `${base}/classification`,
  `${base}/status`,
  `${base}/access-and-provenance`,
  `${base}/dates`,
  `${base}/review`,
  `${base}/about/title`,
  `${base}/about/description`,
  `${base}/about/type`,
  `${base}/about/domain`,
  `${base}/about/version`,
  `${base}/classification/categories`,
  `${base}/classification/keywords`,
  `${base}/classification/jurisdictions`,
  `${base}/status/lifecycle`,
  `${base}/status/update-frequency`,
  `${base}/access-and-provenance/access-rights`,
  `${base}/access-and-provenance/provenance`,
  `${base}/access-and-provenance/creator`,
  `${base}/dates/created`,
  `${base}/dates/last-changed`,
  `${base}/dates/valid`,
  `${base}/dates/coverage`,
  `${base}/dates/area`,
  `${base}/review/frequency`
]
const managePosts = [
  '/manage/data-assets/create',
  `${base}/about/title`,
  `${base}/about/description`,
  `${base}/about/type`,
  `${base}/about/domain`,
  `${base}/about/version`,
  `${base}/classification/categories`,
  `${base}/classification/keywords`,
  `${base}/classification/jurisdictions`,
  `${base}/status/lifecycle`,
  `${base}/status/update-frequency`,
  `${base}/access-and-provenance/access-rights`,
  `${base}/access-and-provenance/provenance`,
  `${base}/access-and-provenance/creator`,
  `${base}/dates/created`,
  `${base}/dates/last-changed`,
  `${base}/dates/valid`,
  `${base}/dates/coverage`,
  `${base}/dates/area`,
  `${base}/review/frequency`
]

describe('The manage pages for people who may not use them (UI-PAGES.md section 2, journeys 2 and 3 criterion 2)', () => {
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

  function stubRoles(roles) {
    stubBackend(
      manageHandlers(
        {
          [`GET ${dataAssetPath}`]: () => dataAssetAnswer(completeDocument()),
          [`GET ${checksPath}`]: () => checksAnswer(),
          'GET /v1/people': () => listAnswer([], { path: '/v1/people' })
        },
        { roles }
      )
    )
  }

  function callsExceptMe() {
    return backendRequests().filter(
      (request) => new URL(request.url).pathname !== '/v1/me'
    )
  }

  test.each([
    ['a catalogue user', ['CatalogueUser']],
    ['someone with only the reserved DataOwner role', ['DataOwner']]
  ])(
    'Should show "Page not found" on every manage page to %s, with no link to them and no call to the API',
    async (_who, roles) => {
      stubRoles(roles)
      const browser = createBrowser(server)

      for (const url of manageGets) {
        const { response, $ } = await browser.get(url)

        expect(response.statusCode, url).toBe(statusCodes.notFound)
        expect(normalise($('h1').text()), url).toBe('Page not found')
        expect(
          $('.govuk-service-navigation a')
            .toArray()
            .map((link) => $(link).attr('href')),
          url
        ).not.toContain('/manage/data-assets')
      }
      expect(callsExceptMe()).toHaveLength(0)
    }
  )

  test('Should show "Page not found" for every manage form, even a changed one or one with no CSRF token, to a catalogue user', async () => {
    stubRoles(['CatalogueUser'])
    const browser = createBrowser(server)
    await browser.get('/privacy')

    for (const url of managePosts) {
      const valid = await browser.post(url, { titleName: 'x' })
      const changed = await browser.post(url, { unexpected: 'x' })
      const noToken = await browser.post(
        url,
        { titleName: 'x' },
        { crumb: null }
      )

      expect(valid.response.statusCode, url).toBe(statusCodes.notFound)
      expect(changed.response.statusCode, url).toBe(statusCodes.notFound)
      expect(noToken.response.statusCode, url).toBe(statusCodes.notFound)
    }
    expect(callsExceptMe()).toHaveLength(0)
  })

  test('Should show an administrator the manage pages of a data asset they manage, but not the page to create one', async () => {
    stubRoles(['Administrator'])
    const browser = createBrowser(server)

    const statuses = {}
    for (const url of manageGets) {
      statuses[url] = (await browser.get(url)).response.statusCode
    }

    expect(statuses).toEqual({
      ...Object.fromEntries(manageGets.map((url) => [url, statusCodes.ok])),
      '/manage/data-assets/create': statusCodes.notFound
    })
  })

  test('Should log a security event, without the page they asked for', async () => {
    stubRoles(['CatalogueUser'])

    await createBrowser(server).get(`${base}/about`)

    const events = logs.entries.filter(({ args }) =>
      JSON.stringify(args).includes('manage-page-refused')
    )
    expect(events).toHaveLength(1)
    // The request log records the path, as it does for every page. The
    // security event holds only a fixed message
    expect(JSON.stringify(events[0].args)).not.toContain(identifier)
  })
})
