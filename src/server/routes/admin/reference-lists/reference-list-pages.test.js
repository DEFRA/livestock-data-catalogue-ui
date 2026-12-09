import { statusCodes } from '#/server/common/constants/status-codes.js'
import {
  clearReferenceDataCache,
  getReferenceList,
  referenceLists
} from '#/server/common/helpers/catalogue-api/reference-data.js'
import { createServer } from '#/server/server.js'
import { administratorHandlers, normalise } from '#/test-helpers/admin.js'
import { expectNoAccessibilityViolations } from '#/test-helpers/axe.js'
import { createBrowser } from '#/test-helpers/browser.js'
import { backendRequests, stubBackend } from '#/test-helpers/catalogue-api.js'
import { apiError } from '#/test-helpers/catalogue-stubs.js'
import {
  referenceListAnswer,
  referenceValueResource
} from '#/test-helpers/records.js'

const listAddress = '/admin/reference-lists'
const problemTitle = 'Sorry, there is a problem with the service'
const codeListSlugs = [
  'update-frequencies',
  'relationship-types',
  'security-classifications'
]
const addableListCount = 13
const listCount = 16

const listNames = [
  'Organisation types',
  'Data asset types',
  'Domains',
  'Data asset lifecycle states',
  'Publication states',
  'Categories',
  'Jurisdictions',
  'Data asset governance roles',
  'Distribution types',
  'Access methods',
  'Distribution formats',
  'Authentication methods',
  'Licences',
  'Update frequencies',
  'Relationship types',
  'Security classifications'
]

describe('Reference lists (S02, S08 to S13, S15 to S17, S19 to S23, S25)', () => {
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
    stubBackend(administratorHandlers())
  })

  function stubList(path, values) {
    stubBackend(
      administratorHandlers({
        [`GET ${path}`]: () => referenceListAnswer(values)
      })
    )
  }

  /** Each card: its title, and its rows by key, with the link in the row */
  function cardsOf($) {
    return $('.govuk-summary-card')
      .toArray()
      .map((card) => ({
        title: normalise($(card).find('.govuk-summary-card__title').text()),
        rows: Object.fromEntries(
          $(card)
            .find('.govuk-summary-list__row')
            .toArray()
            .map((row) => [
              normalise($(row).find('.govuk-summary-list__key').text()),
              normalise($(row).find('.govuk-summary-list__value').text())
            ])
        )
      }))
  }

  describe('Every list', () => {
    test('Should show the 16 lists by name, each with its number of values and whether values can be added', async () => {
      stubList('/v1/domains', [
        referenceValueResource('domains', { code: 'ANIMAL', name: 'Animal' }),
        referenceValueResource('domains', { code: 'HOLDING', name: 'Holding' }),
        referenceValueResource('domains', { code: 'FEED', name: 'Feed' })
      ])
      const { response, $ } = await createBrowser(server).get(listAddress)

      expect(response.statusCode).toBe(statusCodes.ok)
      expect($('title').text()).toContain(
        'Reference lists – Livestock Data Catalogue'
      )
      expect(normalise($('h1').text())).toBe('Reference lists')
      expect($('table')).toHaveLength(0)
      const cards = cardsOf($)
      expect(cards.map(({ title }) => title)).toEqual(listNames)
      expect(cards.find(({ title }) => title === 'Domains').rows).toEqual({
        Values: '3',
        'Can values be added': 'Yes'
      })
      expect(
        cards.filter(({ rows }) => rows['Can values be added'] === 'Yes')
      ).toHaveLength(addableListCount)
      expect(
        cards
          .filter(({ rows }) => rows['Can values be added'] === 'No')
          .map(({ title }) => title)
      ).toEqual([
        'Update frequencies',
        'Relationship types',
        'Security classifications'
      ])
      expect(cards).toHaveLength(listCount)
    })

    test('Should show a count of 0 for a list with no values, and still link it', async () => {
      stubList('/v1/domains', [])
      const { $ } = await createBrowser(server).get(listAddress)

      const domains = cardsOf($).find(({ title }) => title === 'Domains')
      expect(domains.rows).toEqual({
        Values: '0',
        'Can values be added': 'Yes'
      })
      expect(
        $('.govuk-summary-card__title a[href="/admin/reference-lists/domains"]')
      ).toHaveLength(1)
    })

    test('Should link each name to its list, by the end of the API address', async () => {
      const { $ } = await createBrowser(server).get(listAddress)

      const hrefs = $('.govuk-summary-card__title a')
        .toArray()
        .map((link) => $(link).attr('href'))
      expect(hrefs).toEqual(
        Object.values(referenceLists).map((path) =>
          path.replace('/v1/', `${listAddress}/`)
        )
      )
    })

    test('Should read every list from the API each time, never from the cache, so an administrator sees the latest values', async () => {
      const browser = createBrowser(server)
      await browser.get(listAddress)
      await browser.get(listAddress)

      const listCalls = backendRequests().filter((request) =>
        Object.values(referenceLists).includes(new URL(request.url).pathname)
      )
      expect(listCalls).toHaveLength(listCount * 2)
    })

    test('Should show a value another instance has just added, although this instance has the list in its cache', async () => {
      const values = [
        referenceValueResource('domains', { code: 'ANIMAL', name: 'Animal' })
      ]
      stubBackend(
        administratorHandlers({
          'GET /v1/domains': () => referenceListAnswer(values)
        })
      )
      const browser = createBrowser(server)
      const client = {
        get: async () => ({
          body: { data: values },
          cacheControl: 'public, max-age=300'
        })
      }
      await getReferenceList(client, 'domains')
      values.push(
        referenceValueResource('domains', { code: 'HOLDING', name: 'Holding' })
      )

      const overview = await browser.get(listAddress)
      const list = await browser.get(`${listAddress}/domains`)

      expect(
        cardsOf(overview.$).find(({ title }) => title === 'Domains').rows.Values
      ).toBe('2')
      expect(cardsOf(list.$).map(({ title }) => title)).toEqual([
        'Animal',
        'Holding'
      ])
    })

    test.each([
      ['the API fails', () => apiError(500, 'UNEXPECTED'), 503, problemTitle],
      [
        'the API refuses the user',
        () => apiError(403, 'FORBIDDEN'),
        404,
        'Page not found'
      ]
    ])(
      'Should show the right page when %s',
      async (_name, answer, status, title) => {
        stubBackend(administratorHandlers({ 'GET /v1/domains': answer }))
        const { response, $ } = await createBrowser(server).get(listAddress)

        expect(response.statusCode).toBe(status)
        expect(normalise($('h1').text())).toBe(title)
      }
    )

    test('Should have no accessibility problems', async () => {
      const { response } = await createBrowser(server).get(listAddress)

      await expectNoAccessibilityViolations(response.payload)
    })
  })

  describe('One list', () => {
    test('Should show every value by name, with its code and description', async () => {
      stubList('/v1/domains', [
        referenceValueResource('domains', {
          code: 'ANIMAL',
          name: 'Animal',
          description: 'Animals and their health'
        }),
        referenceValueResource('domains', { code: 'HOLDING', name: 'Holding' })
      ])
      const { response, $ } = await createBrowser(server).get(
        `${listAddress}/domains`
      )

      expect(response.statusCode).toBe(statusCodes.ok)
      expect($('title').text()).toContain('Domains – Livestock Data Catalogue')
      expect(normalise($('h1').text())).toBe('Domains')
      expect($('table')).toHaveLength(0)
      expect(cardsOf($)).toEqual([
        {
          title: 'Animal',
          rows: { Code: 'ANIMAL', Description: 'Animals and their health' }
        },
        { title: 'Holding', rows: { Code: 'HOLDING' } }
      ])
      expect($('.govuk-back-link').attr('href')).toBe(listAddress)
    })

    test('Should have an "Add a value" button for a list that takes new values, and no inset text', async () => {
      const { $ } = await createBrowser(server).get(`${listAddress}/domains`)

      expect($('a.govuk-button').text().trim()).toBe('Add a value')
      expect($('a.govuk-button').attr('href')).toBe(
        `${listAddress}/domains/add`
      )
      expect($('.govuk-inset-text')).toHaveLength(0)
    })

    test.each(codeListSlugs)(
      'Should show %s as read only: inset text, and no button to add a value',
      async (slug) => {
        const { response, $ } = await createBrowser(server).get(
          `${listAddress}/${slug}`
        )

        expect(response.statusCode).toBe(statusCodes.ok)
        expect(normalise($('.govuk-inset-text').text())).toBe(
          "This list is set in the service's code. Ask the development team to change it."
        )
        expect($('main a.govuk-button, main button.govuk-button')).toHaveLength(
          0
        )
        expect($('main a[href$="/add"]')).toHaveLength(0)
        expect($('.govuk-summary-card').length).toBeGreaterThan(0)
      }
    )

    test('Should show a category with its vocabulary address, as a link only when it is https', async () => {
      stubList('/v1/categories', [
        referenceValueResource('categories', {
          code: 'MOVEMENT',
          name: 'Animal Movement',
          vocabularyReference: 'https://vocabulary.example.gov.uk/movement'
        }),
        referenceValueResource('categories', {
          code: 'HEALTH',
          name: 'Animal Health',
          vocabularyReference: 'http://vocabulary.example.gov.uk/health'
        })
      ])
      const { $ } = await createBrowser(server).get(`${listAddress}/categories`)

      expect(cardsOf($)).toEqual([
        {
          title: 'Animal Movement',
          rows: {
            Code: 'MOVEMENT',
            'Vocabulary address': 'https://vocabulary.example.gov.uk/movement'
          }
        },
        {
          title: 'Animal Health',
          rows: {
            Code: 'HEALTH',
            'Vocabulary address': 'http://vocabulary.example.gov.uk/health'
          }
        }
      ])
      const links = $('.govuk-summary-card a.govuk-link')
      expect(links).toHaveLength(1)
      expect(links.attr('href')).toBe(
        'https://vocabulary.example.gov.uk/movement'
      )
    })

    test.each([
      ['an http address', 'http://reference.example.gov.uk/gb-eng'],
      ['an address that is not a web address', 'javascript:alert(1)'],
      ['an address with a user name', 'https://user@reference.example.gov.uk']
    ])(
      'Should show a jurisdiction with %s as text, with no link',
      async (_name, reference) => {
        stubList('/v1/jurisdictions', [
          referenceValueResource('jurisdictions', {
            code: 'GB-ENG',
            name: 'England',
            reference
          })
        ])
        const { $ } = await createBrowser(server).get(
          `${listAddress}/jurisdictions`
        )

        expect(cardsOf($)[0].rows.Address).toBe(reference)
        expect($('.govuk-summary-card a')).toHaveLength(0)
      }
    )

    test('Should show a licence with its version and address, and no description', async () => {
      stubList('/v1/licences', [
        referenceValueResource('licences', {
          code: 'OGL',
          name: 'Open Government Licence',
          versionNumber: '3.0',
          reference: 'https://www.example.gov.uk/licence'
        }),
        referenceValueResource('licences', {
          code: 'NOT_APPLICABLE',
          name: 'Not applicable'
        })
      ])
      const { $ } = await createBrowser(server).get(`${listAddress}/licences`)

      expect(cardsOf($)).toEqual([
        {
          title: 'Open Government Licence',
          rows: {
            Code: 'OGL',
            Version: '3.0',
            Address: 'https://www.example.gov.uk/licence'
          }
        },
        { title: 'Not applicable', rows: { Code: 'NOT_APPLICABLE' } }
      ])
    })

    test('Should show a distribution format with its media type', async () => {
      stubList('/v1/distribution-formats', [
        referenceValueResource('distributionFormats', {
          code: 'CSV',
          name: 'CSV',
          mediaType: 'text/csv'
        })
      ])
      const { $ } = await createBrowser(server).get(
        `${listAddress}/distribution-formats`
      )

      expect(cardsOf($)[0].rows).toEqual({
        Code: 'CSV',
        'Media type': 'text/csv'
      })
    })

    test('Should say so when a list has no values', async () => {
      stubList('/v1/domains', [])
      const { $ } = await createBrowser(server).get(`${listAddress}/domains`)

      expect($('main').text()).toContain('This list has no values yet.')
      expect($('.govuk-summary-card')).toHaveLength(0)
    })

    test('Should write what the API sends as text, never as markup', async () => {
      stubList('/v1/domains', [
        referenceValueResource('domains', {
          code: 'ANIMAL',
          name: '<script>alert(1)</script> Animal',
          description: '<b>bold</b>'
        })
      ])
      const { response, $ } = await createBrowser(server).get(
        `${listAddress}/domains`
      )

      expect(response.payload).not.toContain('<script>alert(1)')
      expect(response.payload).not.toContain('<b>bold</b>')
      expect($('.govuk-summary-card__title').text()).toContain(
        '<script>alert(1)</script> Animal'
      )
    })

    test.each([
      ['an address that is not one of the 16 lists', 'colours'],
      ['an address with a different case', 'Domains'],
      ['a path', 'domains%2F..%2Forganisations'],
      ['an API address', 'v1']
    ])(
      'Should show "Page not found" for %s, without calling the API',
      async (_name, slug) => {
        const { response, $ } = await createBrowser(server).get(
          `${listAddress}/${slug}`
        )

        expect(response.statusCode).toBe(statusCodes.notFound)
        expect(normalise($('h1').text())).toBe('Page not found')
        expect(
          backendRequests().filter(
            (request) => new URL(request.url).pathname !== '/v1/me'
          )
        ).toHaveLength(0)
      }
    )

    test('Should show the problem page when the API fails', async () => {
      stubBackend(
        administratorHandlers({
          'GET /v1/domains': () => apiError(500, 'UNEXPECTED')
        })
      )
      const { response, $ } = await createBrowser(server).get(
        `${listAddress}/domains`
      )

      expect(response.statusCode).toBe(statusCodes.serviceUnavailable)
      expect(normalise($('h1').text())).toBe(problemTitle)
    })

    test.each([
      ['a list that takes new values', 'categories'],
      ['a code list', 'update-frequencies'],
      ['a list with no values', 'domains']
    ])('Should have no accessibility problems on %s', async (name, slug) => {
      if (slug === 'domains') {
        stubList('/v1/domains', [])
      } else if (slug === 'categories') {
        stubList('/v1/categories', [
          referenceValueResource('categories', {
            code: 'MOVEMENT',
            name: 'Animal Movement',
            vocabularyReference: 'https://vocabulary.example.gov.uk/movement'
          })
        ])
      }
      const { response } = await createBrowser(server).get(
        `${listAddress}/${slug}`
      )

      await expectNoAccessibilityViolations(response.payload)
    })
  })
})
