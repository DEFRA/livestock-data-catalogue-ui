import * as cheerio from 'cheerio'

import { statusCodes } from '#/server/common/constants/status-codes.js'
import { clearReferenceDataCache } from '#/server/common/helpers/catalogue-api/reference-data.js'
import { createServer } from '#/server/server.js'
import { expectNoAccessibilityViolations } from '#/test-helpers/axe.js'
import { backendRequests, stubBackend } from '#/test-helpers/catalogue-api.js'
import {
  catalogueHandlers,
  apiError,
  dataAssetListAnswer,
  queryOf
} from '#/test-helpers/catalogue-stubs.js'

const signedIn = {
  strategy: 'session',
  credentials: {
    id: '11111111-1111-1111-1111-111111111111',
    displayName: 'Test User',
    accessToken: 'fake-access-token'
  }
}
const problemTitle = 'Sorry, there is a problem with the service'
const agencyId = '00000000-0000-4000-8000-000000000001'
const searchPath = '/v1/data-assets'

function normalise(text) {
  return text.replace(/\s+/g, ' ').trim()
}

function isSearch({ url }) {
  return new URL(url).pathname === searchPath
}

/**
 * The contract's search example, with 5 data assets that were updated on
 * different days, the second one deprecated.
 */
function recentlyUpdatedAnswer(change = () => {}) {
  return dataAssetListAnswer((body) => {
    const [first] = body.data
    body.data = [1, 2, 3, 4, 5].map((number) => {
      const dataAsset = structuredClone(first)
      dataAsset.id = `DA1111${number}`
      dataAsset.attributes.titleName = `Example Data Asset ${number}`
      dataAsset.attributes.modificationDate = `2026-11-0${number}`
      dataAsset.relationships.dataAssetType.data.id =
        number % 2 ? 'MASTER_DATA' : 'REFERENCE_DATA'
      return dataAsset
    })
    body.data[1].relationships.publicationState.data.id = 'DEPRECATED'
    body.meta.total = 12
    body.meta.facets.dataAssetType = []
    change(body)
  })
}

describe('#homeController', () => {
  let server

  beforeAll(async () => {
    server = await createServer()
    await server.initialize()
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  beforeEach(() => {
    clearReferenceDataCache()
    stubBackend(
      catalogueHandlers({
        [`GET ${searchPath}`]: () => recentlyUpdatedAnswer()
      })
    )
  })

  async function loadHome(auth = signedIn) {
    const response = await server.inject({ method: 'GET', url: '/', auth })
    return { response, $: cheerio.load(response.payload) }
  }

  function loadHomeSignedOut() {
    return server.inject({ method: 'GET', url: '/' })
  }

  function tableCalled($, caption) {
    return $('table').filter(
      (_index, element) =>
        normalise($(element).find('caption').text()) === caption
    )
  }

  function headingsOf($, table) {
    return table
      .find('thead th')
      .map((_index, th) => normalise($(th).text()))
      .get()
  }

  describe('When the catalogue has data assets', () => {
    test('Should show the service name as the title, with one heading and a lead paragraph', async () => {
      const { response, $ } = await loadHome()

      expect(response.statusCode).toBe(statusCodes.ok)
      expect($('title').text()).toBe('Livestock Data Catalogue')
      expect($('h1')).toHaveLength(1)
      expect(normalise($('h1').text())).toBe('Livestock Data Catalogue')
      expect($('h1').hasClass('govuk-heading-xl')).toBe(true)
      expect(normalise($('main p.govuk-body-l').first().text())).toBe(
        'Find livestock data, who is responsible for it and how to get it.'
      )
    })

    test('Should have a search form that sends the words to the search page with GET and checks nothing in the browser', async () => {
      const { $ } = await loadHome()
      const form = $('main form')

      expect(form).toHaveLength(1)
      expect(form.attr('method')).toBe('get')
      expect(form.attr('action')).toBe('/data-assets')
      expect(form.attr('novalidate')).toBeDefined()
      expect(form.find('input[name="crumb"]')).toHaveLength(0)

      const input = form.find('input[name="q"]')
      const label = $(`label[for="${input.attr('id')}"]`)
      expect(input.attr('type')).toBe('search')
      expect(input.attr('required')).toBeUndefined()
      expect(input.attr('maxlength')).toBeUndefined()
      expect(normalise(label.text())).toBe('Search data assets')
      expect(label.hasClass('govuk-label--m')).toBe(true)
      expect(normalise($('.govuk-hint').text())).toBe(
        'For example, animal movement or breed'
      )
      expect(normalise(form.find('button').text())).toBe('Search')
    })

    test('Should browse by domain, with a link and a count for each domain that has data assets (journey 1 criterion 1)', async () => {
      const { $ } = await loadHome()
      const table = tableCalled($, 'Browse by domain')

      expect(table).toHaveLength(1)
      expect(table.find('caption').hasClass('govuk-table__caption--m')).toBe(
        true
      )
      expect(headingsOf($, table)).toEqual(['Domain', 'Data assets'])
      expect(
        table
          .find('tbody tr')
          .map((_index, row) => [
            [
              normalise($(row).find('th').text()),
              $(row).find('th a').attr('href'),
              normalise($(row).find('td').text())
            ]
          ])
          .get()
      ).toEqual([
        ['Animal', '/data-assets?domain=ANIMAL', '1'],
        ['Holding', '/data-assets?domain=HOLDING', '2']
      ])
    })

    test('Should browse by owning organisation, with a link to its search and a count', async () => {
      const { $ } = await loadHome()
      const table = tableCalled($, 'Browse by organisation')

      expect(table).toHaveLength(1)
      expect(headingsOf($, table)).toEqual([
        'Owning organisation',
        'Data assets'
      ])
      const row = table.find('tbody tr').first()
      expect(normalise(row.find('th').text())).toBe('Example Agency')
      expect(row.find('th a').attr('href')).toBe(
        `/data-assets?organisation=${agencyId}`
      )
      expect(normalise(row.find('td').text())).toBe('1')
    })

    test('Should put the two browse tables side by side from tablet width, and the recently updated table full width', async () => {
      const { $ } = await loadHome()

      expect($('.govuk-grid-column-one-half table')).toHaveLength(2)
      expect(
        $('.govuk-grid-column-full table.govuk-table--small-text-until-tablet')
      ).toHaveLength(1)
    })

    test('Should let a name or a title that is one long word break in the first cell of each table, so no table is wider than a 320 px screen (WCAG 1.4.10)', async () => {
      const { $ } = await loadHome()

      for (const caption of [
        'Browse by domain',
        'Browse by organisation',
        'Recently updated'
      ]) {
        const cells = tableCalled($, caption).find('tbody tr > :first-child')

        expect(cells.length, caption).toBeGreaterThan(0)
        cells.each((_index, cell) => {
          expect($(cell).hasClass('app-break-anywhere'), caption).toBe(true)
        })
      }
    })

    test('Should list the data assets as the API gives them, with type, date and a yellow Deprecated tag', async () => {
      const { $ } = await loadHome()
      const table = tableCalled($, 'Recently updated')
      const rows = table
        .find('tbody tr')
        .map((_index, row) => [
          [
            normalise($(row).find('th').text()),
            $(row).find('th a').attr('href'),
            normalise($(row).find('td').eq(0).text()),
            normalise($(row).find('td').eq(1).text())
          ]
        ])
        .get()

      expect(headingsOf($, table)).toEqual([
        'Data asset',
        'Type',
        'Last updated'
      ])
      expect(rows).toEqual([
        [
          'Example Data Asset 1',
          '/data-assets/DA11111',
          'Master Data',
          '1 November 2026'
        ],
        [
          'Example Data Asset 2 Deprecated',
          '/data-assets/DA11112',
          'Reference Data',
          '2 November 2026'
        ],
        [
          'Example Data Asset 3',
          '/data-assets/DA11113',
          'Master Data',
          '3 November 2026'
        ],
        [
          'Example Data Asset 4',
          '/data-assets/DA11114',
          'Reference Data',
          '4 November 2026'
        ],
        [
          'Example Data Asset 5',
          '/data-assets/DA11115',
          'Master Data',
          '5 November 2026'
        ]
      ])
      const tags = table.find('.govuk-tag')
      expect(tags).toHaveLength(1)
      expect(tags.hasClass('govuk-tag--yellow')).toBe(true)
      expect(normalise(tags.text())).toBe('Deprecated')
    })

    test('Should give every table a caption', async () => {
      const { $ } = await loadHome()

      expect($('table')).toHaveLength(3)
      expect($('table caption')).toHaveLength(3)
    })

    test('Should explain what the catalogue is under About the catalogue', async () => {
      const { $ } = await loadHome()
      const heading = $('h2').filter(
        (_index, element) =>
          normalise($(element).text()) === 'About the catalogue'
      )

      expect(heading).toHaveLength(1)
      expect(heading.hasClass('govuk-heading-m')).toBe(true)
      expect(heading.nextAll('p.govuk-body')).toHaveLength(2)
    })

    test('Should ask the API for only the 5 most recently updated, and for nothing that only managers may see (journey 1 criterion 5)', async () => {
      await loadHome()

      const query = queryOf(backendRequests().find(isSearch))
      expect(query.get('sort')).toBe('-modificationDate')
      expect(query.get('page[size]')).toBe('5')
      expect([...query.keys()].sort()).toEqual(['page[size]', 'sort'])
    })

    test('Should send the user their own access token, and never put it on the page', async () => {
      const { response } = await loadHome()

      expect(
        backendRequests().find(isSearch).headers.get('authorization')
      ).toBe('Bearer fake-access-token')
      expect(response.payload).not.toContain('fake-access-token')
    })

    test('Should show text from the API as text, never as markup', async () => {
      stubBackend(
        catalogueHandlers({
          [`GET ${searchPath}`]: () =>
            recentlyUpdatedAnswer((body) => {
              body.data[0].attributes.titleName =
                '<script>alert("title")</script>'
              body.meta.facets.domain[0].name = '<img src=x onerror=alert(1)>'
            })
        })
      )

      const { response, $ } = await loadHome()

      expect(response.payload).not.toContain('<script>alert')
      expect(response.payload).not.toContain('<img src=x')
      expect($('main').text()).toContain('<script>alert("title")</script>')
      expect($('main').text()).toContain('<img src=x onerror=alert(1)>')
    })

    test('Should leave out a browse table that has no rows, because a table with no rows tells users nothing', async () => {
      stubBackend(
        catalogueHandlers({
          [`GET ${searchPath}`]: () =>
            recentlyUpdatedAnswer((body) => {
              body.meta.facets.organisation = []
            })
        })
      )

      const { $ } = await loadHome()
      const captions = $('caption')
        .map((_index, caption) => normalise($(caption).text()))
        .get()

      expect(captions).toEqual(['Browse by domain', 'Recently updated'])
    })

    test('Should show a data asset whose type the lists cannot name, with no type and never its code', async () => {
      stubBackend(
        catalogueHandlers({
          [`GET ${searchPath}`]: () =>
            recentlyUpdatedAnswer((body) => {
              body.data[0].relationships.dataAssetType.data.id = 'UNLISTED'
            })
        })
      )

      const { response, $ } = await loadHome()
      const row = $('tbody tr').filter((_index, element) =>
        $(element).text().includes('Example Data Asset 1')
      )

      expect(response.statusCode).toBe(statusCodes.ok)
      expect(response.payload).not.toContain('UNLISTED')
      expect(normalise(row.find('td').eq(0).text())).toBe('')
    })

    test('Should have no problems axe can find', async () => {
      const { response } = await loadHome()

      await expectNoAccessibilityViolations(response.payload)
    })
  })

  describe('When the catalogue has no published data assets yet', () => {
    beforeEach(() => {
      stubBackend(
        catalogueHandlers({
          [`GET ${searchPath}`]: () =>
            dataAssetListAnswer((body) => {
              body.data = []
              body.meta.total = 0
              body.meta.page.totalPages = 0
              body.meta.facets = {
                dataAssetType: [],
                domain: [],
                category: [],
                organisation: [],
                deliveryGroup: []
              }
            })
        })
      )
    })

    test('Should say so in place of the 3 tables, and still offer the search and the explanation', async () => {
      const { response, $ } = await loadHome()

      expect(response.statusCode).toBe(statusCodes.ok)
      expect($('table')).toHaveLength(0)
      expect(normalise($('main').text())).toContain(
        'There are no published data assets yet.'
      )
      expect($('main form input[name="q"]')).toHaveLength(1)
      expect(normalise($('main').text())).toContain('About the catalogue')
    })

    test('Should have no problems axe can find', async () => {
      const { response } = await loadHome()

      await expectNoAccessibilityViolations(response.payload)
    })
  })

  describe('When something goes wrong', () => {
    test.each([
      [
        'the API fails',
        () => apiError(500, 'UNEXPECTED'),
        statusCodes.serviceUnavailable
      ],
      [
        'the API is asked too often',
        () => apiError(429, 'TOO_MANY_REQUESTS'),
        statusCodes.tooManyRequests
      ],
      [
        'the API answers with something the UI cannot read',
        () => [
          JSON.stringify({ data: 'not a list' }),
          {
            status: 200,
            headers: { 'content-type': 'application/vnd.api+json' }
          }
        ],
        statusCodes.badGateway
      ]
    ])(
      'Should show the problem page, with no details, when %s',
      async (_scenario, answer, expectedStatus) => {
        stubBackend(catalogueHandlers({ [`GET ${searchPath}`]: answer }))

        const { response, $ } = await loadHome()

        expect(response.statusCode).toBe(expectedStatus)
        expect($('title').text()).toBe(
          `${problemTitle} – Livestock Data Catalogue`
        )
        expect($('main').text()).not.toMatch(/UNEXPECTED|TOO_MANY|\b50\d\b/)
        await expectNoAccessibilityViolations(response.payload)
      }
    )

    test('Should show the problem page when the list of data asset types cannot be read', async () => {
      stubBackend(
        catalogueHandlers({
          'GET /v1/data-asset-types': () => apiError(500, 'UNEXPECTED')
        })
      )

      const { response } = await loadHome()

      expect(response.statusCode).toBe(statusCodes.serviceUnavailable)
    })

    test('Should send someone who is not signed in to sign in, without calling the API', async () => {
      const response = await loadHomeSignedOut()

      expect(response.statusCode).toBe(statusCodes.found)
      expect(response.headers.location).toBe('/auth/sign-in?next=%2F')
      expect(backendRequests()).toHaveLength(0)
    })
  })
})
