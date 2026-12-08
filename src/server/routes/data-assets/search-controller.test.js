import { vi } from 'vitest'
import * as cheerio from 'cheerio'

import { statusCodes } from '#/server/common/constants/status-codes.js'
import { clearReferenceDataCache } from '#/server/common/helpers/catalogue-api/reference-data.js'
import { createServer } from '#/server/server.js'
import { expectNoAccessibilityViolations } from '#/test-helpers/axe.js'
import { backendRequests, stubBackend } from '#/test-helpers/catalogue-api.js'
import {
  apiError,
  catalogueHandlers,
  dataAssetListAnswer,
  errorAnswer,
  queryOf,
  recordListAnswer
} from '#/test-helpers/catalogue-stubs.js'

const signedIn = {
  strategy: 'session',
  credentials: {
    id: '11111111-1111-1111-1111-111111111111',
    displayName: 'Test User',
    accessToken: 'fake-access-token'
  }
}
const searchPath = '/v1/data-assets'
const searchTitle = 'Search data assets'
const serviceName = 'Livestock Data Catalogue'
const tooLongMessage = 'Search terms must be 100 characters or fewer'
const agencyId = '00000000-0000-4000-8000-000000000001'
const deliveryGroupId = '00000000-0000-4000-8000-000000000101'
const fakeSearchWords = 'fake-secret-search-words'

function normalise(text) {
  return text.replace(/\s+/g, ' ').trim()
}

function isSearch({ url }) {
  return new URL(url).pathname === searchPath
}

function searchRequests() {
  return backendRequests().filter(isSearch)
}

// Identifiers use the digits 1 to 9 and letters but I and L
const identifierCharacters = '123456789ABCDEFGHJKMNPQRSTUVWXYZ'

function dataAssetIdentifier(number) {
  return `DA1111${identifierCharacters.charAt(number - 1)}`
}

/**
 * The contract's search example with the values this test's lists can name,
 * and the facets a catalogue with a few data assets would give.
 */
function searchAnswer({ results = 1, total = results, change } = {}) {
  return dataAssetListAnswer((body) => {
    const [first] = body.data
    first.relationships.dataAssetType.data.id = 'MASTER_DATA'
    body.data = Array.from({ length: results }, (_value, index) => {
      const dataAsset = structuredClone(first)
      dataAsset.id = dataAssetIdentifier(index + 1)
      if (index > 0) {
        dataAsset.attributes.titleName = `Example Data Asset ${index + 1}`
      }
      return dataAsset
    })
    body.meta.total = total
    body.meta.page.totalPages = Math.ceil(total / 10)
    body.meta.facets = {
      dataAssetType: [
        { value: 'MASTER_DATA', name: 'Master Data', count: 3 },
        { value: 'REFERENCE_DATA', name: 'Reference Data', count: 2 }
      ],
      domain: [
        { value: 'ANIMAL', name: 'Animal', count: 4 },
        { value: 'HOLDING', name: 'Holding', count: 1 }
      ],
      category: [{ value: 'MOVEMENT', name: 'Animal Movement', count: 4 }],
      organisation: [{ value: agencyId, name: 'Example Agency', count: 5 }],
      deliveryGroup: [
        { value: deliveryGroupId, name: 'Example Delivery Group', count: 1 }
      ]
    }
    change?.(body)
  })
}

function stubSearch(answer = () => searchAnswer()) {
  stubBackend(catalogueHandlers({ [`GET ${searchPath}`]: answer }))
}

describe('#searchController', () => {
  let server
  let logged

  beforeAll(async () => {
    server = await createServer()
    server.ext('onRequest', (request, h) => {
      for (const level of ['trace', 'debug', 'info', 'warn', 'error']) {
        const original = request.logger[level].bind(request.logger)
        request.logger[level] = (...args) => {
          logged.push({ level, args })
          return original(...args)
        }
      }
      return h.continue
    })
    await server.initialize()
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  beforeEach(() => {
    logged = []
    clearReferenceDataCache()
    stubSearch()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  async function search(query = '', auth = signedIn) {
    const response = await server.inject({
      method: 'GET',
      url: `/data-assets${query}`,
      auth
    })
    return { response, $: cheerio.load(response.payload) }
  }

  function fieldset($, legend) {
    return $('fieldset').filter(
      (_index, element) =>
        normalise($(element).find('legend').text()) === legend
    )
  }

  function optionsOf($, legend) {
    return fieldset($, legend)
      .find('.govuk-checkboxes__item')
      .map((_index, item) => ({
        value: $(item).find('input').attr('value'),
        text: normalise($(item).find('label').text()),
        checked: $(item).find('input').attr('checked') !== undefined
      }))
      .get()
  }

  function selectedFilters($) {
    return $('h2')
      .filter(
        (_index, element) => normalise($(element).text()) === 'Selected filters'
      )
      .next('ul')
      .find('li')
      .map((_index, item) => ({
        text: normalise($(item).contents().first().text()),
        remove: $(item).find('a').attr('href'),
        hidden: normalise($(item).find('.govuk-visually-hidden').text())
      }))
      .get()
  }

  function resultsOf($) {
    return $('#results ul.govuk-list > li')
      .map((_index, item) => ({
        title: normalise($(item).find('h2 a').text()),
        href: $(item).find('h2 a').attr('href'),
        tag: normalise($(item).find('.govuk-tag').text()),
        paragraphs: $(item)
          .find('p')
          .map((_i, paragraph) => normalise($(paragraph).text()))
          .get()
      }))
      .get()
  }

  describe('The page', () => {
    test('Should have the search words field as the heading, in a GET form that checks nothing in the browser', async () => {
      const { response, $ } = await search()
      const form = $('main form')
      const input = form.find('input[name="q"]')
      const label = $(`label[for="${input.attr('id')}"]`)

      expect(response.statusCode).toBe(statusCodes.ok)
      expect($('title').text()).toBe(`${searchTitle} – ${serviceName}`)
      expect($('h1')).toHaveLength(1)
      expect($('h1').find('label')).toHaveLength(1)
      expect(label.hasClass('govuk-label--l')).toBe(true)
      expect(normalise(label.text())).toBe(searchTitle)
      expect(input.attr('type')).toBe('search')
      expect(form).toHaveLength(1)
      expect(form.attr('method')).toBe('get')
      expect(form.attr('action')).toBe('/data-assets')
      expect(form.attr('novalidate')).toBeDefined()
      expect(form.find('input[name="crumb"]')).toHaveLength(0)
      expect(input.attr('required')).toBeUndefined()
      expect(input.attr('maxlength')).toBeUndefined()
    })

    test('Should have a Search button and an Apply filters button that is secondary', async () => {
      const { $ } = await search()
      const buttons = $('main form button')
        .map((_index, button) => ({
          text: normalise($(button).text()),
          secondary: $(button).hasClass('govuk-button--secondary')
        }))
        .get()

      expect(buttons).toEqual([
        { text: 'Search', secondary: false },
        { text: 'Apply filters', secondary: true }
      ])
    })

    test('Should show the number of data assets, with the singular for 1', async () => {
      const { $ } = await search()

      expect(normalise($('#results > p.govuk-body').first().text())).toBe(
        '1 data asset'
      )
    })

    test('Should show the number with a thousands separator for more than a thousand', async () => {
      stubSearch(() => searchAnswer({ total: 1234 }))

      const { $ } = await search()

      expect(normalise($('#results > p.govuk-body').first().text())).toBe(
        '1,234 data assets'
      )
    })

    test('Should show each result as a link, the start of the description, and who owns it and when it was updated (journey 1 criterion 2)', async () => {
      const { $ } = await search()

      expect(resultsOf($)).toEqual([
        {
          title: 'Example Animal Movements',
          href: '/data-assets/DA11111',
          tag: '',
          paragraphs: [
            'Example movements of cattle, sheep, goats and pigs between holdings',
            'Master Data owned by Example Agency, in the Animal domain. Last updated 1 October 2026.'
          ]
        }
      ])
      expect($('#results h2 a').hasClass('govuk-link')).toBe(true)
      expect($('#results h2').hasClass('govuk-heading-s')).toBe(true)
    })

    test('Should separate results with visible section breaks, and no break after the last', async () => {
      stubSearch(() => searchAnswer({ results: 3 }))

      const { $ } = await search()

      expect($('#results ul.govuk-list > li')).toHaveLength(3)
      expect(
        $('#results hr.govuk-section-break--visible.govuk-section-break--m')
      ).toHaveLength(2)
    })

    test('Should mark a deprecated data asset with a yellow Deprecated tag (journey 1 criterion 6)', async () => {
      stubSearch(() =>
        searchAnswer({
          change(body) {
            body.data[0].relationships.publicationState.data.id = 'DEPRECATED'
          }
        })
      )

      const { $ } = await search()

      expect(resultsOf($)[0].tag).toBe('Deprecated')
      expect($('#results .govuk-tag').hasClass('govuk-tag--yellow')).toBe(true)
    })

    test('Should leave a name out of the details when the lists cannot give it, never showing the code', async () => {
      stubSearch(() =>
        searchAnswer({
          change(body) {
            body.data[0].relationships.dataAssetType.data.id = 'UNLISTED'
            delete body.data[0].relationships.domain
            body.data[0].relationships.organisation.data.id =
              '00000000-0000-4000-8000-000000000999'
            delete body.data[0].attributes.modificationDate
          }
        })
      )

      const { response, $ } = await search()

      expect(response.payload).not.toContain('UNLISTED')
      expect(resultsOf($)[0].paragraphs).toHaveLength(1)
    })

    test('Should show text from the API and the user as text, never as markup', async () => {
      stubSearch(() =>
        searchAnswer({
          change(body) {
            body.data[0].attributes.titleName =
              '<script>alert("title")</script>'
            body.data[0].attributes.description = '<img src=x onerror=alert(2)>'
            body.meta.facets.domain[0].name = '<b>Animal</b>'
          }
        })
      )

      const { response, $ } = await search(
        '?q=%3Cscript%3Ealert(1)%3C/script%3E'
      )

      expect(response.statusCode).toBe(statusCodes.ok)
      expect(response.payload).not.toContain('<script>alert')
      expect(response.payload).not.toContain('<img src=x')
      expect(response.payload).not.toContain('<b>Animal</b>')
      expect(resultsOf($)[0].title).toBe('<script>alert("title")</script>')
      expect($('input[name="q"]').val()).toBe('<script>alert(1)</script>')
    })

    test('Should show search words that try to break out of the field as text', async () => {
      const { response, $ } = await search(
        `?q=${encodeURIComponent('"><img src=x onerror=alert(1)>')}`
      )

      expect(response.payload).not.toContain('<img src=x')
      expect($('input[name="q"]').val()).toBe('"><img src=x onerror=alert(1)>')
    })

    test('Should show Skip to results before the filters, linking to the results and to the Frontend skip link script', async () => {
      const { response, $ } = await search()
      const skip = $('a.app-skip-to-results')

      expect(skip).toHaveLength(1)
      expect(normalise(skip.text())).toBe('Skip to results')
      expect(skip.attr('href')).toBe('#results')
      expect(skip.attr('data-module')).toBe('govuk-skip-link')
      expect($('#results')).toHaveLength(1)
      expect(response.payload.indexOf('app-skip-to-results')).toBeLessThan(
        response.payload.indexOf('type="checkbox"')
      )
    })

    test('Should show the Data assets link in the navigation, now the page is built', async () => {
      const { $ } = await search()
      const links = $('.govuk-service-navigation__link')
        .map((_index, link) => [
          [normalise($(link).text()), $(link).attr('href')]
        ])
        .get()

      expect(links).toContainEqual(['Data assets', '/data-assets'])
    })

    test('Should have no problems axe can find', async () => {
      const { response } = await search()

      await expectNoAccessibilityViolations(response.payload)
    })
  })

  describe('Search words', () => {
    test('Should send the words to the API as filter[search], and keep them in the field (journey 1 criterion 2)', async () => {
      const { $ } = await search('?q=animal+movement')

      expect(queryOf(searchRequests()[0]).get('filter[search]')).toBe(
        'animal movement'
      )
      expect($('input[name="q"]').val()).toBe('animal movement')
    })

    test('Should trim the words and make runs of spaces single before they are sent', async () => {
      await search('?q=%20%20animal%20%20%20movement%20')

      expect(queryOf(searchRequests()[0]).get('filter[search]')).toBe(
        'animal movement'
      )
    })

    test.each([
      ['no words', ''],
      ['words that are only spaces', '?q=%20%20'],
      ['words given more than once', '?q=animal&q=movement']
    ])('Should send no search words for %s', async (_scenario, query) => {
      const { $ } = await search(query)

      expect(queryOf(searchRequests()[0]).has('filter[search]')).toBe(false)
      expect($('input[name="q"]').val() ?? '').toBe('')
    })

    test('Should give the results in the order the API gives them, and ask for no sort of its own', async () => {
      await search('?q=animal')

      expect(queryOf(searchRequests()[0]).has('sort')).toBe(false)
    })

    test('Should accept 100 characters', async () => {
      const { response } = await search(`?q=${'a'.repeat(100)}`)

      expect(response.statusCode).toBe(statusCodes.ok)
    })
  })

  describe('Search words over 100 characters (journey 1 criterion 8)', () => {
    const words = `${'long '.repeat(20)}extra`

    test('Should show the GOV.UK error pattern with the title starting "Error: " and the words kept', async () => {
      const { response, $ } = await search(`?q=${encodeURIComponent(words)}`)
      const summary = $('.govuk-error-summary')
      const input = $('input[name="q"]')

      expect(words.length).toBeGreaterThan(100)
      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect($('title').text()).toBe(`Error: ${searchTitle} – ${serviceName}`)
      expect(normalise(summary.find('h2').text())).toBe('There is a problem')
      expect(
        summary
          .find('li a')
          .map((_index, link) => [
            [normalise($(link).text()), $(link).attr('href')]
          ])
          .get()
      ).toEqual([[tooLongMessage, '#q']])
      expect(input.hasClass('govuk-input--error')).toBe(true)
      expect(normalise($('#q-error').text())).toBe(`Error: ${tooLongMessage}`)
      expect(input.attr('aria-describedby')).toContain('q-error')
      expect(input.val()).toBe(words)
      expect($('.govuk-error-summary').index()).toBeLessThan(input.index())
    })

    test('Should show no results, no count and no advice about no matches', async () => {
      const { $ } = await search(`?q=${encodeURIComponent(words)}`)

      expect($('#results ul.govuk-list')).toHaveLength(0)
      expect(normalise($('#results').text())).toBe('')
      expect(normalise($('main').text())).not.toContain(
        'There are no matching data assets'
      )
      expect($('.govuk-pagination')).toHaveLength(0)
    })

    test('Should not ask the API for results, so the words go nowhere', async () => {
      await search(`?q=${encodeURIComponent(words)}`)

      expect(searchRequests()).toHaveLength(0)
    })

    test('Should show the filters with their options and no counts, ticked as in the address', async () => {
      const { $ } = await search(
        `?q=${encodeURIComponent(words)}&domain=ANIMAL&type=MASTER_DATA&organisation=${agencyId}`
      )

      expect(optionsOf($, 'Data asset type')).toEqual([
        { value: 'MASTER_DATA', text: 'Master Data', checked: true },
        { value: 'REFERENCE_DATA', text: 'Reference Data', checked: false }
      ])
      expect(optionsOf($, 'Domain')).toEqual([
        { value: 'ANIMAL', text: 'Animal', checked: true },
        { value: 'HOLDING', text: 'Holding', checked: false }
      ])
      expect(optionsOf($, 'Owning organisation')).toEqual([
        { value: agencyId, text: 'Example Agency', checked: true }
      ])
      expect(optionsOf($, 'Delivery group')).toEqual([
        {
          value: deliveryGroupId,
          text: 'Example Delivery Group',
          checked: false
        }
      ])
      expect($('fieldset').text()).not.toMatch(/\(\d+\)/)
    })

    test('Should show the same error when the API refuses the words, which it counts its own way', async () => {
      stubSearch(() => errorAnswer(searchPath, 400, 'searchTermsTooLong'))

      const { response, $ } = await search('?q=animal')

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect($('title').text()).toBe(`Error: ${searchTitle} – ${serviceName}`)
      expect(normalise($('#q-error').text())).toBe(`Error: ${tooLongMessage}`)
      expect($('input[name="q"]').val()).toBe('animal')
      expect(optionsOf($, 'Domain')).toHaveLength(2)
    })

    test('Should have no problems axe can find', async () => {
      const { response } = await search(`?q=${encodeURIComponent(words)}`)

      await expectNoAccessibilityViolations(response.payload)
    })
  })

  describe('Filters (journey 1 criteria 3 and 5)', () => {
    test('Should show each filter that has options, with the count of data assets each would find', async () => {
      const { $ } = await search()

      expect(
        $('fieldset legend')
          .map((_index, legend) => normalise($(legend).text()))
          .get()
      ).toEqual([
        'Data asset type',
        'Domain',
        'Category',
        'Owning organisation',
        'Delivery group'
      ])
      expect(optionsOf($, 'Data asset type')).toEqual([
        { value: 'MASTER_DATA', text: 'Master Data (3)', checked: false },
        { value: 'REFERENCE_DATA', text: 'Reference Data (2)', checked: false }
      ])
      expect(optionsOf($, 'Domain')[0]).toEqual({
        value: 'ANIMAL',
        text: 'Animal (4)',
        checked: false
      })
      expect(optionsOf($, 'Owning organisation')).toEqual([
        { value: agencyId, text: 'Example Agency (5)', checked: false }
      ])
    })

    test('Should let a long name break in the filters, the selected filters and each result, so nothing is wider than a 320 px screen (WCAG 1.4.10)', async () => {
      const { $ } = await search('?domain=ANIMAL')

      expect(
        $('.govuk-checkboxes__label.govuk-\\!-text-break-word')
      ).toHaveLength($('.govuk-checkboxes__label').length)
      expect($('.govuk-checkboxes__label').length).toBeGreaterThan(0)
      expect(
        $('#results .govuk-list > li h2')
          .first()
          .hasClass('govuk-!-text-break-word')
      ).toBe(true)
      expect(
        $('#results .govuk-list > li p.govuk-body-s')
          .first()
          .hasClass('govuk-!-text-break-word')
      ).toBe(true)
      expect(
        $('#results ul.govuk-list li')
          .first()
          .hasClass('govuk-!-text-break-word')
      ).toBe(true)
    })

    test('Should use small checkboxes with small legends, named for the address parameters', async () => {
      const { $ } = await search()

      expect($('.govuk-checkboxes--small')).toHaveLength(5)
      expect($('legend.govuk-fieldset__legend--s')).toHaveLength(5)
      expect(
        $('.govuk-checkboxes__input')
          .map((_index, input) => $(input).attr('name'))
          .get()
          .filter((name, index, names) => names.indexOf(name) === index)
      ).toEqual([
        'type',
        'domain',
        'category',
        'organisation',
        'delivery-group'
      ])
      const ids = $('input[type="checkbox"]')
        .map((_index, input) => $(input).attr('id'))
        .get()
      expect(new Set(ids).size).toBe(ids.length)
    })

    test('Should leave out a filter that has no options', async () => {
      stubSearch(() =>
        searchAnswer({
          change(body) {
            body.meta.facets.deliveryGroup = []
            body.meta.facets.category = []
          }
        })
      )

      const { $ } = await search()

      expect(
        $('fieldset legend')
          .map((_index, legend) => normalise($(legend).text()))
          .get()
      ).toEqual(['Data asset type', 'Domain', 'Owning organisation'])
    })

    test('Should leave out a filter that the facets do not give at all', async () => {
      stubSearch(() =>
        searchAnswer({
          change(body) {
            delete body.meta.facets.deliveryGroup
          }
        })
      )

      const { $ } = await search()

      expect(fieldset($, 'Delivery group')).toHaveLength(0)
      expect(fieldset($, 'Domain')).toHaveLength(1)
    })

    test('Should leave out the whole filter section when no filter has options', async () => {
      stubSearch(() =>
        searchAnswer({
          results: 0,
          change(body) {
            body.meta.facets = {
              dataAssetType: [],
              domain: [],
              category: [],
              organisation: [],
              deliveryGroup: []
            }
          }
        })
      )

      const { $ } = await search('?q=zzz')

      expect($('fieldset')).toHaveLength(0)
      expect(normalise($('main').text())).not.toContain('Apply filters')
      expect($('a.app-skip-to-results')).toHaveLength(0)
    })

    test('Should tick the options in the address, and send each filter to the API with its values joined, so values widen within a filter and narrow across', async () => {
      const { $ } = await search(
        `?type=MASTER_DATA&type=REFERENCE_DATA&domain=ANIMAL&category=MOVEMENT&organisation=${agencyId}&delivery-group=${deliveryGroupId}`
      )
      const query = queryOf(searchRequests()[0])

      expect(
        optionsOf($, 'Data asset type').map(({ checked }) => checked)
      ).toEqual([true, true])
      expect(query.get('filter[dataAssetType]')).toBe(
        'MASTER_DATA,REFERENCE_DATA'
      )
      expect(query.get('filter[domain]')).toBe('ANIMAL')
      expect(query.get('filter[category]')).toBe('MOVEMENT')
      expect(query.get('filter[organisation]')).toBe(agencyId)
      expect(query.get('filter[deliveryGroup]')).toBe(deliveryGroupId)
    })

    test('Should ask the API for page 1, and for nothing that only managers may see', async () => {
      await search('?q=animal&domain=ANIMAL')

      const query = queryOf(searchRequests()[0])
      expect([...query.keys()].sort()).toEqual([
        'filter[domain]',
        'filter[search]',
        'page[number]'
      ])
      expect(query.get('page[number]')).toBe('1')
    })

    test('Should list the selected filters with a Remove link that keeps the words and every other filter', async () => {
      const { $ } = await search(
        '?q=animal&domain=ANIMAL&type=MASTER_DATA&type=REFERENCE_DATA'
      )

      expect(selectedFilters($)).toEqual([
        {
          text: 'Master Data',
          remove: '/data-assets?q=animal&type=REFERENCE_DATA&domain=ANIMAL',
          hidden: 'filter Master Data'
        },
        {
          text: 'Reference Data',
          remove: '/data-assets?q=animal&type=MASTER_DATA&domain=ANIMAL',
          hidden: 'filter Reference Data'
        },
        {
          text: 'Animal',
          remove: '/data-assets?q=animal&type=MASTER_DATA&type=REFERENCE_DATA',
          hidden: 'filter Animal'
        }
      ])
      expect(
        $('h2')
          .filter((_i, h2) => normalise($(h2).text()) === 'Selected filters')
          .hasClass('govuk-heading-s')
      ).toBe(true)
    })

    test('Should show a Clear filters link that keeps the words, only when a filter is chosen', async () => {
      const chosen = await search('?q=animal&domain=ANIMAL')
      const none = await search('?q=animal')
      const clear = (page) =>
        page
          .$('a')
          .filter((_i, a) => normalise(page.$(a).text()) === 'Clear filters')

      expect(clear(chosen).attr('href')).toBe('/data-assets?q=animal')
      expect(clear(none)).toHaveLength(0)
      expect(selectedFilters(none.$)).toEqual([])
    })

    test('Should clear the filters to the search page itself when there are no search words', async () => {
      const { $ } = await search('?domain=ANIMAL')
      const clear = $('a').filter(
        (_i, a) => normalise($(a).text()) === 'Clear filters'
      )

      expect(clear.attr('href')).toBe('/data-assets')
    })

    test('Should keep a chosen option that would find nothing, with a count of 0', async () => {
      stubSearch(() =>
        searchAnswer({
          change(body) {
            body.meta.facets.domain = [
              { value: 'ANIMAL', name: 'Animal', count: 4 }
            ]
          }
        })
      )

      const { $ } = await search('?domain=HOLDING')

      expect(optionsOf($, 'Domain')).toEqual([
        { value: 'ANIMAL', text: 'Animal (4)', checked: false },
        { value: 'HOLDING', text: 'Holding (0)', checked: true }
      ])
    })

    test('Should ignore unknown filter values, which are never ticked, listed or kept in an address', async () => {
      const { response, $ } = await search(
        '?domain=NOT_A_DOMAIN&type=%3Cscript%3E&organisation=not-a-uuid&category=MOVEMENT&delivery-group=%00&q=animal'
      )
      const query = queryOf(searchRequests()[0])

      expect(response.statusCode).toBe(statusCodes.ok)
      expect(selectedFilters($)).toEqual([
        {
          text: 'Animal Movement',
          remove: '/data-assets?q=animal',
          hidden: 'filter Animal Movement'
        }
      ])
      expect(
        $('input[type="checkbox"]:checked')
          .map((_i, input) => $(input).attr('value'))
          .get()
      ).toEqual(['MOVEMENT'])
      expect(response.payload).not.toContain('NOT_A_DOMAIN')
      expect(query.has('filter[dataAssetType]')).toBe(false)
      expect(query.has('filter[organisation]')).toBe(false)
      expect(query.has('filter[deliveryGroup]')).toBe(false)
    })

    test('Should show the results, not an error, when a filter is repeated more than 100 times', async () => {
      const repeated = Array.from({ length: 150 }, () => 'domain=ANIMAL').join(
        '&'
      )

      const { response, $ } = await search(`?${repeated}`)

      expect(response.statusCode).toBe(statusCodes.ok)
      expect(queryOf(searchRequests()[0]).get('filter[domain]')).toBe('ANIMAL')
      expect(selectedFilters($).map(({ text }) => text)).toEqual(['Animal'])
    })

    test('Should ignore the parameters the page does not take, and never send them to the API', async () => {
      await search(
        '?filter[managed]=true&sort=titleName&include=approvedBy&page[size]=100'
      )

      const query = queryOf(searchRequests()[0])
      expect([...query.keys()]).toEqual(['page[number]'])
    })
  })

  describe('Pages of results (journey 1 criterion 4)', () => {
    beforeEach(() => {
      stubSearch(() => searchAnswer({ results: 10, total: 95 }))
    })

    test('Should show the page in the title, on the first page too, when there are several', async () => {
      const first = await search()
      const second = await search('?page=2')

      expect(first.$('title').text()).toBe(
        `${searchTitle} (page 1 of 10) – ${serviceName}`
      )
      expect(second.$('title').text()).toBe(
        `${searchTitle} (page 2 of 10) – ${serviceName}`
      )
      expect(queryOf(searchRequests()[1]).get('page[number]')).toBe('2')
    })

    test('Should not show the page in the title when there is one page', async () => {
      stubSearch(() => searchAnswer({ results: 3 }))

      const { $ } = await search()

      expect($('title').text()).toBe(`${searchTitle} – ${serviceName}`)
      expect($('.govuk-pagination')).toHaveLength(0)
    })

    test('Should show pagination that keeps the words and filters in every address', async () => {
      const { $ } = await search('?q=animal&domain=ANIMAL&page=5')
      const nav = $('nav.govuk-pagination')
      const hrefs = nav
        .find('a')
        .map((_i, link) => $(link).attr('href'))
        .get()

      expect(nav).toHaveLength(1)
      expect(nav.attr('aria-label')).toBe('Pagination')
      expect(hrefs).toEqual([
        '/data-assets?q=animal&domain=ANIMAL&page=4',
        '/data-assets?q=animal&domain=ANIMAL',
        '/data-assets?q=animal&domain=ANIMAL&page=4',
        '/data-assets?q=animal&domain=ANIMAL&page=5',
        '/data-assets?q=animal&domain=ANIMAL&page=6',
        '/data-assets?q=animal&domain=ANIMAL&page=10',
        '/data-assets?q=animal&domain=ANIMAL&page=6'
      ])
      expect(nav.find('[aria-current="page"]').text().trim()).toBe('5')
    })

    test('Should show 10 results to a page', async () => {
      const { $ } = await search()

      expect($('#results ul.govuk-list > li')).toHaveLength(10)
    })

    test('Should have no problems axe can find', async () => {
      const { response } = await search('?q=animal&page=3')

      await expectNoAccessibilityViolations(response.payload)
    })
  })

  describe('Page numbers that are not right (journey 1 criterion 9)', () => {
    test.each([
      ['0', '?q=animal&page=0'],
      ['text', '?q=animal&page=abc'],
      ['a negative number', '?q=animal&page=-1'],
      ['a fraction', '?q=animal&page=1.5'],
      ['nothing', '?q=animal&page='],
      ['a page number given twice', '?q=animal&page=1&page=2'],
      ['a number that is too large', '?q=animal&page=99999999999']
    ])(
      'Should go back to page 1 with the same search for %s, without asking the API',
      async (_scenario, query) => {
        const { response } = await search(query)

        expect(response.statusCode).toBe(statusCodes.seeOther)
        expect(response.headers.location).toBe('/data-assets?q=animal')
        expect(searchRequests()).toHaveLength(0)
      }
    )

    test('Should keep the known filters, and drop the unknown ones, when it goes back to page 1', async () => {
      const { response } = await search(
        '?domain=ANIMAL&domain=%3Cb%3E&type=MASTER_DATA&page=x'
      )

      expect(response.headers.location).toBe(
        '/data-assets?type=MASTER_DATA&domain=ANIMAL'
      )
    })

    test('Should go back to page 1 when the page is past the last, with the same search', async () => {
      stubSearch(() =>
        searchAnswer({
          results: 0,
          total: 25,
          change(body) {
            body.meta.page.number = 9
          }
        })
      )

      const { response } = await search('?q=animal&domain=ANIMAL&page=9')

      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(response.headers.location).toBe(
        '/data-assets?q=animal&domain=ANIMAL'
      )
    })

    test('Should go back to page 1 when there are no results at all and a later page was asked for', async () => {
      stubSearch(() => searchAnswer({ results: 0, total: 0 }))

      const { response } = await search('?q=zzz&page=2')

      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(response.headers.location).toBe('/data-assets?q=zzz')
    })

    test('Should show the last page without a redirect', async () => {
      stubSearch(() => searchAnswer({ results: 5, total: 25 }))

      const { response } = await search('?page=3')

      expect(response.statusCode).toBe(statusCodes.ok)
    })
  })

  describe('When nothing matches (journey 1 criterion 7)', () => {
    beforeEach(() => {
      stubSearch(() => searchAnswer({ results: 0, total: 0 }))
    })

    test('Should say there are no matching data assets, and how to improve the search', async () => {
      const { response, $ } = await search('?q=zzz')

      expect(response.statusCode).toBe(statusCodes.ok)
      expect(normalise($('#results > p.govuk-body').first().text())).toBe(
        'There are no matching data assets.'
      )
      expect(normalise($('#results').text())).toContain(
        'Improve your results by:'
      )
      expect(
        $('#results ul.govuk-list--bullet li')
          .map((_i, item) => normalise($(item).text()))
          .get()
      ).toEqual([
        'checking your spelling',
        'using fewer words',
        'searching for something less specific'
      ])
    })

    test('Should also suggest removing filters when some are chosen', async () => {
      const { $ } = await search('?q=zzz&domain=ANIMAL')

      expect(
        $('#results ul.govuk-list--bullet li')
          .map((_i, item) => normalise($(item).text()))
          .get()
      ).toEqual([
        'removing filters',
        'checking your spelling',
        'using fewer words',
        'searching for something less specific'
      ])
    })

    test('Should have no problems axe can find', async () => {
      const { response } = await search('?q=zzz&domain=ANIMAL')

      await expectNoAccessibilityViolations(response.payload)
    })
  })

  describe('Search words are never logged', () => {
    test('Should not log the words when a search works', async () => {
      await search(`?q=${fakeSearchWords}`)

      expect(JSON.stringify(logged)).not.toContain(fakeSearchWords)
    })

    test.each([
      ['the API fails', () => apiError(500, 'UNEXPECTED')],
      ['the API is asked too often', () => apiError(429, 'TOO_MANY_REQUESTS')]
    ])(
      'Should log the failure, but not the words, when %s',
      async (_scenario, answer) => {
        stubSearch(answer)

        await search(`?q=${fakeSearchWords}`)

        expect(logged.length).toBeGreaterThan(0)
        expect(JSON.stringify(logged)).not.toContain(fakeSearchWords)
      }
    )

    test('Should not log the words when the API refuses them', async () => {
      stubSearch(() => errorAnswer(searchPath, 400, 'searchTermsTooLong'))

      await search(`?q=${fakeSearchWords}`)

      expect(JSON.stringify(logged)).not.toContain(fakeSearchWords)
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
      ],
      [
        'the API says a query parameter is not allowed, which is a defect in the UI',
        () => apiError(400, 'INVALID_QUERY_PARAMETER'),
        statusCodes.internalServerError
      ]
    ])(
      'Should show the problem page, with no details, when %s',
      async (_scenario, answer, expectedStatus) => {
        stubSearch(answer)

        const { response, $ } = await search('?q=animal')

        expect(response.statusCode).toBe(expectedStatus)
        expect($('title').text()).toBe(
          `Sorry, there is a problem with the service – ${serviceName}`
        )
        expect($('main').text()).not.toContain('UNEXPECTED')
        await expectNoAccessibilityViolations(response.payload)
      }
    )

    test.each([
      ['/v1/organisations', 'the organisations'],
      ['/v1/delivery-groups', 'the delivery groups'],
      ['/v1/domains', 'a reference list']
    ])('Should show the problem page when %s cannot be read', async (path) => {
      stubBackend(
        catalogueHandlers({
          [`GET ${path}`]: () => apiError(500, 'UNEXPECTED'),
          [`GET ${searchPath}`]: () => searchAnswer()
        })
      )

      const { response } = await search()

      expect(response.statusCode).toBe(statusCodes.serviceUnavailable)
    })

    test('Should follow the organisations list to its end, because the API pages every list', async () => {
      stubBackend(
        catalogueHandlers({
          [`GET ${searchPath}`]: () => searchAnswer(),
          'GET /v1/organisations': (request) => {
            const page = queryOf(request).get('page[number]')
            return recordListAnswer('/v1/organisations', (body) => {
              if (page === '2') {
                body.data[0].id = '00000000-0000-4000-8000-000000000002'
                body.data[0].attributes.name = 'Second Agency'
                body.links.next = null
              } else {
                body.links.next =
                  '/v1/organisations?page%5Bnumber%5D=2&page%5Bsize%5D=100'
              }
            })
          }
        })
      )

      const { $ } = await search(
        '?organisation=00000000-0000-4000-8000-000000000002'
      )

      expect(selectedFilters($)[0].text).toBe('Second Agency')
    })

    test('Should read the organisations and delivery groups once for several searches, because their names are kept for everyone (UD11)', async () => {
      await search()
      await search('?q=animal')

      const paths = backendRequests().map(({ url }) => new URL(url).pathname)
      expect(paths.filter((path) => path === '/v1/organisations')).toHaveLength(
        1
      )
      expect(
        paths.filter((path) => path === '/v1/delivery-groups')
      ).toHaveLength(1)
    })

    test('Should send someone who is not signed in to sign in, keeping the search, without calling the API', async () => {
      const response = await server.inject({
        method: 'GET',
        url: '/data-assets?q=animal&domain=ANIMAL'
      })

      expect(response.statusCode).toBe(statusCodes.found)
      expect(response.headers.location).toBe(
        `/auth/sign-in?next=${encodeURIComponent('/data-assets?q=animal&domain=ANIMAL')}`
      )
      expect(backendRequests()).toHaveLength(0)
    })

    test('Should send the user their own access token, and never put it on the page', async () => {
      const { response } = await search('?q=animal')

      expect(searchRequests()[0].headers.get('authorization')).toBe(
        'Bearer fake-access-token'
      )
      expect(response.payload).not.toContain('fake-access-token')
    })
  })
})
