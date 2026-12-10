import { statusCodes } from '#/server/common/constants/status-codes.js'
import { clearReferenceDataCache } from '#/server/common/helpers/catalogue-api/reference-data.js'
import { createServer } from '#/server/server.js'
import { captureLogs, normalise } from '#/test-helpers/admin.js'
import { expectNoAccessibilityViolations } from '#/test-helpers/axe.js'
import { createBrowser } from '#/test-helpers/browser.js'
import { backendRequests } from '#/test-helpers/catalogue-api.js'
import { apiError, errorAnswer } from '#/test-helpers/catalogue-stubs.js'
import { fieldErrorAnswer } from '#/test-helpers/records.js'
import {
  addAddress,
  base,
  dataAssetAddress,
  dataAssetsPath,
  ids,
  lookedUp,
  relatedAddress,
  relatedDocument,
  relationshipsPath,
  searchResult,
  stubRelatedApi
} from '#/test-helpers/related-resources.js'

/**
 * Choosing the data asset a resource is related to (UI-PAGES.md section 5.9,
 * UD14, S16, and the design review's interim decision for question 4): a GET
 * search on the same address, then, only when it finds something, radios of at
 * most 10 results, "No data assets match" with the words when there are none,
 * and "Refine your search" above 10. It shows only what the user can see and
 * never the data asset itself, and an identifier finds its data asset.
 */

const noWords =
  "Enter words from the data asset's title or description, or its identifier"
const selectMessage = 'Select the data asset'
const takesItOut =
  'Catalogue users will see this change as soon as you save it.'

describe('Search for the data asset a resource is related to (UI-PAGES.md section 5.9)', () => {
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

  const changes = (state) => state.requests

  // Identifiers use the letters a data asset's identifier may have
  const letters = 'ABCDEFGHJKMNP'
  const identifierOf = (index) => `DA2111${letters[index]}`
  const matches = (count) =>
    Array.from({ length: count }, (_unused, index) =>
      searchResult(
        identifierOf(index),
        `Example Match ${String(index + 1).padStart(2, '0')}`
      )
    )

  /** A browser that has been through the first page, as a user has */
  async function started() {
    const browser = createBrowser(server)
    await browser.get(addAddress)
    await browser.post(addAddress, {
      revision: '3',
      relationshipType: 'DERIVED_FROM',
      isInCatalogue: 'yes'
    })
    return browser
  }

  function searchAddress(words) {
    return `${dataAssetAddress}?${new URLSearchParams({ q: words })}`
  }

  function summaryOf($) {
    return $('.govuk-error-summary__list a')
      .toArray()
      .map((link) => [normalise($(link).text()), $(link).attr('href')])
  }

  const radiosOf = ($) =>
    $('.govuk-radios__item')
      .toArray()
      .map((item) => [
        normalise($(item).find('label').text()),
        normalise($(item).find('.govuk-hint').text()),
        $(item).find('input').attr('value')
      ])

  describe('Nothing searched yet', () => {
    test('Should show the heading and only the search form, with no radios, no description and no button to add', async () => {
      const state = stubRelatedApi()
      const browser = await started()

      const { response, $ } = await browser.get(dataAssetAddress)

      expect(response.statusCode).toBe(statusCodes.ok)
      expect($('title').text()).toContain(
        'Which data asset is it? – Livestock Data Catalogue'
      )
      expect(normalise($('h1').text())).toBe('Which data asset is it?')
      const form = $('form[method="get"]')
      expect(form).toHaveLength(1)
      expect(form.attr('action')).toBe(dataAssetAddress)
      expect(normalise(form.find('label').text())).toBe(
        'Search for a data asset'
      )
      expect(normalise(form.find('.govuk-hint').text())).toBe(
        'Enter words from its title or description, or its identifier'
      )
      expect(form.find('input[name="q"]').val() ?? '').toBe('')
      expect(normalise(form.find('button').text())).toBe('Search')
      expect(form.find('button').hasClass('govuk-button--secondary')).toBe(true)
      expect($('.govuk-radios')).toHaveLength(0)
      expect($('main form[method="post"]')).toHaveLength(0)
      expect($('textarea')).toHaveLength(0)
      expect($('.govuk-error-summary')).toHaveLength(0)
      expect($('.govuk-back-link').attr('href')).toBe(addAddress)
      expect(state.searches).toHaveLength(0)
      await expectNoAccessibilityViolations(response.payload)
    })

    test('Should say on a published data asset that a change is seen at once', async () => {
      stubRelatedApi({ document: relatedDocument({ state: 'PUBLISHED' }) })
      const browser = await started()

      const { $ } = await browser.get(dataAssetAddress)

      expect(normalise($('.govuk-inset-text').text())).toBe(takesItOut)
    })

    test('Should keep where the user came from in the search form', async () => {
      stubRelatedApi()
      const browser = await started()

      const { $ } = await browser.get(`${dataAssetAddress}?return=publish`)

      expect($('form[method="get"] input[name="return"]').attr('value')).toBe(
        'publish'
      )
    })
  })

  describe('Searching with words that are no use', () => {
    test.each([
      ['no words', ''],
      ['only spaces', '   ']
    ])(
      'Should show an error on the search box for %s, with no results and no call to the API',
      async (_name, words) => {
        const state = stubRelatedApi({ results: matches(3) })
        const browser = await started()

        const { response, $ } = await browser.get(searchAddress(words))

        expect(response.statusCode).toBe(statusCodes.badRequest)
        expect($('title').text()).toContain('Error: ')
        expect(summaryOf($)).toEqual([[noWords, '#q']])
        expect(normalise($('#q-error').text())).toBe(`Error: ${noWords}`)
        expect($('#q').val()).toBe('')
        expect($('.govuk-radios')).toHaveLength(0)
        expect($('main form[method="post"]')).toHaveLength(0)
        expect(state.searches).toHaveLength(0)
        await expectNoAccessibilityViolations(response.payload)
      }
    )

    test('Should treat words given more than once as no words, as the search page does', async () => {
      const state = stubRelatedApi({ results: matches(3) })
      const browser = await started()

      const { response, $ } = await browser.get(
        `${dataAssetAddress}?q=cattle&q=sheep`
      )

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(summaryOf($)).toEqual([[noWords, '#q']])
      expect(state.searches).toHaveLength(0)
    })

    test('Should refuse more than 100 characters, with the words kept, and no call to the API', async () => {
      const state = stubRelatedApi({ results: matches(3) })
      const browser = await started()
      const words = 'w'.repeat(101)

      const { response, $ } = await browser.get(searchAddress(words))

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(summaryOf($)).toEqual([
        ['Search terms must be 100 characters or fewer', '#q']
      ])
      expect($('#q').val()).toBe(words)
      expect(state.searches).toHaveLength(0)
    })

    test("Should show the API's own refusal of words that are too long, counted its way, as it shows its own check", async () => {
      stubRelatedApi({
        overrides: {
          [`GET ${dataAssetsPath}`]: () =>
            errorAnswer('/v1/data-assets', 400, 'searchTermsTooLong')
        }
      })
      const browser = await started()

      const { response, $ } = await browser.get(searchAddress('cattle'))

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(summaryOf($)).toEqual([
        ['Search terms must be 100 characters or fewer', '#q']
      ])
      expect($('#q').val()).toBe('cattle')
      expect($('.govuk-radios')).toHaveLength(0)
    })

    test('Should show the problem page when the API fails to search', async () => {
      stubRelatedApi({
        overrides: {
          [`GET ${dataAssetsPath}`]: () => apiError(500, 'UNEXPECTED')
        }
      })
      const browser = await started()

      const { response } = await browser.get(searchAddress('cattle'))

      expect(response.statusCode).toBe(statusCodes.serviceUnavailable)
    })
  })

  describe('Searching with words that find nothing', () => {
    test('Should say no data assets match, with the words, and show no radios, no description and no button to add', async () => {
      const state = stubRelatedApi({ results: [] })
      const browser = await started()

      const { response, $ } = await browser.get(searchAddress('  llama  '))

      expect(response.statusCode).toBe(statusCodes.ok)
      expect(normalise($('main p.govuk-body').first().text())).toBe(
        'No data assets match “llama”. Check the spelling or try other words.'
      )
      expect($('#q').val()).toBe('llama')
      expect($('.govuk-radios')).toHaveLength(0)
      expect($('main form[method="post"]')).toHaveLength(0)
      expect($('.govuk-error-summary')).toHaveLength(0)
      expect(state.searches).toEqual([
        { 'filter[search]': 'llama', 'page[size]': '11' }
      ])
      await expectNoAccessibilityViolations(response.payload)
    })

    test('Should say so when the only match is the data asset itself, which is never offered', async () => {
      stubRelatedApi({
        results: [searchResult('DA11115', 'Example Animal Movements')]
      })
      const browser = await started()

      const { $ } = await browser.get(searchAddress('movements'))

      expect(normalise($('main p.govuk-body').first().text())).toContain(
        'No data assets match'
      )
      expect($('.govuk-radios')).toHaveLength(0)
    })

    test('Should show the words as text, never as markup', async () => {
      stubRelatedApi({ results: [] })
      const browser = await started()

      const { $ } = await browser.get(
        searchAddress('<script>alert(1)</script>')
      )

      expect($('main script')).toHaveLength(0)
      expect(normalise($('main p.govuk-body').first().text())).toContain(
        '“<script>alert(1)</script>”'
      )
    })
  })

  describe('Searching with words that find data assets', () => {
    test('Should offer each as a radio with its title and its identifier as the hint, under a legend that asks which of these it is, and a description and a button that names the action', async () => {
      stubRelatedApi({ results: matches(3) })
      const browser = await started()

      const { response, $ } = await browser.get(searchAddress('match'))

      expect(response.statusCode).toBe(statusCodes.ok)
      expect(normalise($('legend').first().text())).toBe(
        'Which of these is it?'
      )
      expect($('legend').first().hasClass('govuk-fieldset__legend--m')).toBe(
        true
      )
      expect(radiosOf($)).toEqual([
        ['Example Match 01', 'DA2111A', 'DA2111A'],
        ['Example Match 02', 'DA2111B', 'DA2111B'],
        ['Example Match 03', 'DA2111C', 'DA2111C']
      ])
      expect($('.govuk-radios__input:checked')).toHaveLength(0)
      expect(normalise($('label[for="description"]').text())).toBe(
        'Describe the relationship (optional)'
      )
      expect(normalise($('main form[method="post"] button').text())).toBe(
        'Add related resource'
      )
      expect($('.govuk-error-summary')).toHaveLength(0)
      expect($('main').text()).not.toContain('Refine your search')
      await expectNoAccessibilityViolations(response.payload)
    })

    test('Should post to the same address with the words in a hidden field, never in the address, and carry the CSRF token and the revision', async () => {
      stubRelatedApi({ results: matches(2) })
      const browser = await started()

      const { $ } = await browser.get(searchAddress('two words'))

      const form = $('form[method="post"]')
      expect(form.attr('action')).toBe(dataAssetAddress)
      expect(form.find('input[name="q"]').attr('value')).toBe('two words')
      expect(form.find('input[name="q"]').attr('type')).toBe('hidden')
      expect(form.find('input[name="crumb"]').attr('value')).toBeTruthy()
      expect(form.find('input[name="revision"]').attr('value')).toBe('3')
    })

    test('Should offer 10 results with no mention of refining the search', async () => {
      stubRelatedApi({ results: matches(10) })
      const browser = await started()

      const { $ } = await browser.get(searchAddress('match'))

      expect(radiosOf($)).toHaveLength(10)
      expect($('main').text()).not.toContain('Refine your search')
    })

    test('Should offer only the first 10 of more, with how many there are above them and "Refine your search", and never an 11th radio', async () => {
      stubRelatedApi({ results: matches(11), total: 23 })
      const browser = await started()

      const { response, $ } = await browser.get(searchAddress('match'))

      expect(radiosOf($)).toHaveLength(10)
      expect($('main').text()).not.toContain('Example Match 11')
      expect(normalise($('main h2').first().text())).toBe('Refine your search')
      expect(normalise($('main h2 + p').first().text())).toBe(
        'Showing the first 10 of 23 matches. Add more words to narrow your search.'
      )
      // Above the radios
      const text = $('main').text()
      expect(text.indexOf('Showing the first 10')).toBeLessThan(
        text.indexOf('Example Match 01')
      )
      await expectNoAccessibilityViolations(response.payload)
    })

    test('Should leave the data asset itself out of the results, and count only the others', async () => {
      stubRelatedApi({
        results: [
          ...matches(5).slice(0, 2),
          searchResult('DA11115', 'Example Animal Movements'),
          ...matches(5).slice(2)
        ],
        total: 6
      })
      const browser = await started()

      const { $ } = await browser.get(searchAddress('movements'))

      expect(radiosOf($).map(([label]) => label)).toEqual([
        'Example Match 01',
        'Example Match 02',
        'Example Match 03',
        'Example Match 04',
        'Example Match 05'
      ])
      expect(radiosOf($).flat()).not.toContain('DA11115')
      expect($('main').text()).not.toContain('Refine your search')
    })

    test('Should count the matches without the data asset itself when there are more than 10', async () => {
      stubRelatedApi({
        results: [
          searchResult('DA11115', 'Example Animal Movements'),
          ...matches(10)
        ],
        total: 31
      })
      const browser = await started()

      const { $ } = await browser.get(searchAddress('movements'))

      expect(radiosOf($)).toHaveLength(10)
      expect(normalise($('main h2 + p').first().text())).toBe(
        'Showing the first 10 of 30 matches. Add more words to narrow your search.'
      )
    })

    test('Should show every title as text, never as markup', async () => {
      stubRelatedApi({
        results: [searchResult('DA2111A', '<img src=x onerror=alert(1)>')]
      })
      const browser = await started()

      const { $ } = await browser.get(searchAddress('img'))

      expect($('main img')).toHaveLength(0)
      expect(radiosOf($)[0][0]).toBe('<img src=x onerror=alert(1)>')
    })
  })

  describe('Searching with an identifier', () => {
    test('Should find the data asset by its identifier as well as by words, and offer it first', async () => {
      const state = stubRelatedApi({
        results: matches(2),
        lookups: { DA11112: lookedUp('DA11112', 'Example Source Data') }
      })
      const browser = await started()

      const { $ } = await browser.get(searchAddress('DA11112'))

      expect(radiosOf($).map(([label, hint]) => [label, hint])).toEqual([
        ['Example Source Data', 'DA11112'],
        ['Example Match 01', 'DA2111A'],
        ['Example Match 02', 'DA2111B']
      ])
      expect(state.searches[0]['filter[search]']).toBe('DA11112')
    })

    test('Should find it when the identifier is typed in lower case', async () => {
      stubRelatedApi({
        lookups: { DA11112: lookedUp('DA11112', 'Example Source Data') }
      })
      const browser = await started()

      const { $ } = await browser.get(searchAddress('da11112'))

      expect(radiosOf($)).toEqual([
        ['Example Source Data', 'DA11112', 'DA11112']
      ])
    })

    test('Should offer it once when the search also finds it, and count it once', async () => {
      stubRelatedApi({
        results: [
          searchResult('DA11112', 'Example Source Data'),
          ...matches(1)
        ],
        lookups: { DA11112: lookedUp('DA11112', 'Example Source Data') }
      })
      const browser = await started()

      const { $ } = await browser.get(searchAddress('DA11112'))

      expect(radiosOf($).map(([label]) => label)).toEqual([
        'Example Source Data',
        'Example Match 01'
      ])
    })

    test('Should count the data asset the identifier finds among the matches', async () => {
      stubRelatedApi({
        results: matches(11),
        total: 40,
        lookups: { DA11112: lookedUp('DA11112', 'Example Source Data') }
      })
      const browser = await started()

      const { $ } = await browser.get(searchAddress('DA11112'))

      expect(radiosOf($)).toHaveLength(10)
      expect(radiosOf($)[0][0]).toBe('Example Source Data')
      expect(normalise($('main h2 + p').first().text())).toBe(
        'Showing the first 10 of 41 matches. Add more words to narrow your search.'
      )
    })

    test('Should say no data assets match when the identifier is one the user cannot see or that does not exist, which look the same', async () => {
      stubRelatedApi({ results: [] })
      const browser = await started()

      const { response, $ } = await browser.get(searchAddress('DA11119'))

      expect(response.statusCode).toBe(statusCodes.ok)
      expect($('.govuk-radios')).toHaveLength(0)
      expect(normalise($('main p.govuk-body').first().text())).toBe(
        'No data assets match “DA11119”. Check the spelling or try other words.'
      )
    })

    /** The data assets that were asked for by their identifier, other than the page's own */
    function lookups() {
      return backendRequests()
        .map((request) => new URL(request.url).pathname)
        .filter((path) => /^\/v1\/data-assets\/DA/.test(path))
        .filter((path) => path !== '/v1/data-assets/DA11115')
    }

    test('Should not look up the data asset itself, which is never offered', async () => {
      const state = stubRelatedApi({ results: [] })
      const browser = await started()

      const { $ } = await browser.get(searchAddress('DA11115'))

      expect($('.govuk-radios')).toHaveLength(0)
      expect(lookups()).toHaveLength(0)
      expect(state.searches).toHaveLength(1)
    })

    test('Should not look up words that only look like an identifier', async () => {
      stubRelatedApi({ results: [] })
      const browser = await started()

      await browser.get(searchAddress('DA1111I'))
      await browser.get(searchAddress('DA111112'))

      expect(lookups()).toHaveLength(0)
    })

    test('Should show the problem page when looking the identifier up fails for another reason', async () => {
      stubRelatedApi({
        results: [],
        overrides: {
          [`GET ${dataAssetsPath}/DA11112`]: () => apiError(500, 'UNEXPECTED')
        }
      })
      const browser = await started()

      const { response } = await browser.get(searchAddress('DA11112'))

      expect(response.statusCode).toBe(statusCodes.serviceUnavailable)
    })
  })

  describe('The words are never logged', () => {
    test('Should keep the search words out of every log entry, for a search and for the form that saves', async () => {
      stubRelatedApi({ results: matches(2) })
      const browser = await started()
      logs.clear()

      await browser.get(searchAddress('confidential cattle'))
      await browser.post(dataAssetAddress, {
        q: 'confidential cattle',
        ...{
          revision: '3',
          targetResourceIdentifier: 'DA2111A',
          description: ''
        }
      })

      expect(logs.text()).not.toContain('confidential')
      expect(logs.text()).not.toContain('cattle')
    })
  })

  describe('A user who has to sign in', () => {
    const signIn = (path) => `/auth/sign-in?next=${encodeURIComponent(path)}`

    test('Should be returned to the page without the search words, which are not carried to the sign-in page', async () => {
      stubRelatedApi({ results: matches(2) })
      const browser = createBrowser(server, null)

      const { response } = await browser.get(
        `${dataAssetAddress}?q=confidential+cattle&return=publish`
      )

      expect(response.statusCode).toBe(statusCodes.found)
      expect(response.headers.location).toBe(signIn(dataAssetAddress))
      expect(response.headers.location).not.toContain('confidential')
      expect(logs.text()).not.toContain('confidential')
    })

    test('Should be told the answer was not saved, with a sign in that returns to the page without the words, when the form that saves is sent', async () => {
      stubRelatedApi({ results: matches(2) })
      const browser = createBrowser(server, null)

      const { response, $ } = await browser.post(dataAssetAddress, {
        q: 'confidential cattle',
        ...{ revision: '3', targetResourceIdentifier: 'DA2111A' }
      })

      expect(response.statusCode).toBe(statusCodes.unauthorized)
      expect($('main h1 + p').text()).toContain('We did not save your answer.')
      expect($('main a.govuk-button').attr('href')).toBe(
        signIn(dataAssetAddress)
      )
      expect(response.payload).not.toContain('confidential')
    })

    test('Should be returned with the query on every other manage page, as before', async () => {
      stubRelatedApi()
      const browser = createBrowser(server, null)

      const { response } = await browser.get(
        `${base}/about/title?return=publish`
      )

      expect(response.headers.location).toBe(
        signIn(`${base}/about/title?return=publish`)
      )
    })
  })

  describe('Choosing one', () => {
    const chosen = (fields = {}) => ({
      revision: '3',
      targetResourceIdentifier: 'DA2111B',
      description: 'It is derived from it',
      ...fields
    })

    test('Should save the relationship with the type from the first page, the identifier chosen and the revision the page was opened at, and go back to the summary', async () => {
      const state = stubRelatedApi({ results: matches(3) })
      const browser = await started()
      await browser.get(searchAddress('match'))

      const { response } = await browser.post(dataAssetAddress, {
        q: 'match',
        ...chosen()
      })

      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(response.headers.location).toBe(relatedAddress)
      expect(changes(state)).toEqual([
        {
          method: 'POST',
          path: relationshipsPath,
          ifMatch: '"3"',
          document: {
            data: {
              type: 'dataAssetRelationships',
              attributes: {
                targetResourceIdentifier: 'DA2111B',
                description: 'It is derived from it'
              },
              relationships: {
                relationshipType: {
                  data: { type: 'relationshipTypes', id: 'DERIVED_FROM' }
                }
              }
            }
          }
        }
      ])
    })

    test('Should save a data asset found by its identifier, and leave a blank description out', async () => {
      const state = stubRelatedApi({
        lookups: { DA11112: lookedUp('DA11112', 'Example Source Data') }
      })
      const browser = await started()

      await browser.post(dataAssetAddress, {
        q: 'DA11112',
        ...chosen({ targetResourceIdentifier: 'DA11112', description: '' })
      })

      expect(changes(state)[0].document.data.attributes).toEqual({
        targetResourceIdentifier: 'DA11112'
      })
    })

    test('Should log that it was saved, with identifiers only', async () => {
      stubRelatedApi({ results: matches(3) })
      const browser = await started()
      logs.clear()

      await browser.post(dataAssetAddress, { q: 'match', ...chosen() })

      const saved = logs.entries.find(({ args }) =>
        JSON.stringify(args).includes('related-resource-added')
      )
      expect(saved.args[0].record).toEqual({
        type: 'dataAssetRelationships',
        id: ids.created,
        dataAsset: 'DA11115'
      })
      expect(logs.text()).not.toContain('It is derived from it')
    })

    test('Should ask for the data asset, with the results again and the description kept, when none is chosen', async () => {
      const state = stubRelatedApi({ results: matches(3) })
      const browser = await started()

      const { response, $ } = await browser.post(dataAssetAddress, {
        q: 'match',
        ...chosen({ targetResourceIdentifier: undefined })
      })

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect($('title').text()).toContain('Error: ')
      expect(summaryOf($)).toEqual([
        [selectMessage, '#targetResourceIdentifier']
      ])
      expect(radiosOf($)).toHaveLength(3)
      expect($('#description').val()).toBe('It is derived from it')
      expect($('#q').val()).toBe('match')
      expect(changes(state)).toHaveLength(0)
      await expectNoAccessibilityViolations(response.payload)
    })

    test('Should refuse a data asset the search did not offer, as the same message, and send nothing', async () => {
      const state = stubRelatedApi({ results: matches(3) })
      const browser = await started()

      const { response, $ } = await browser.post(dataAssetAddress, {
        q: 'match',
        ...chosen({ targetResourceIdentifier: 'DA99999' })
      })

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(summaryOf($)).toEqual([
        [selectMessage, '#targetResourceIdentifier']
      ])
      expect(changes(state)).toHaveLength(0)
    })

    test('Should refuse the data asset itself, which is never offered, and send nothing', async () => {
      const state = stubRelatedApi({
        results: [
          searchResult('DA11115', 'Example Animal Movements'),
          ...matches(1)
        ]
      })
      const browser = await started()

      const { response } = await browser.post(dataAssetAddress, {
        q: 'movements',
        ...chosen({ targetResourceIdentifier: 'DA11115' })
      })

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(changes(state)).toHaveLength(0)
    })

    test('Should refuse a choice with search words that find nothing now, and send nothing', async () => {
      const state = stubRelatedApi({ results: [] })
      const browser = await started()

      const { response, $ } = await browser.post(dataAssetAddress, {
        q: 'match',
        ...chosen()
      })

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(summaryOf($)[0]).toEqual([
        selectMessage,
        '#targetResourceIdentifier'
      ])
      expect(changes(state)).toHaveLength(0)
    })

    test.each([
      ['UNKNOWN_DATA_ASSET', 404, selectMessage],
      ['RELATED_TO_ITSELF', 422, 'A data asset cannot be related to itself'],
      [
        'RELATIONSHIP_ALREADY_RECORDED',
        409,
        'This data asset already has this relationship'
      ],
      ['LIST_FULL', 409, 'A data asset can have up to 100 related resources']
    ])(
      'Should show %s on the radios, with the results and the answers kept',
      async (code, status, message) => {
        stubRelatedApi({
          results: matches(3),
          answer: () => fieldErrorAnswer(status, code)
        })
        const browser = await started()

        const { response, $ } = await browser.post(dataAssetAddress, {
          q: 'match',
          ...chosen()
        })

        expect(response.statusCode).toBe(statusCodes.badRequest)
        expect(summaryOf($)).toEqual([[message, '#targetResourceIdentifier']])
        expect($('.govuk-radios__input:checked').val()).toBe('DA2111B')
        expect(radiosOf($)).toHaveLength(3)
        expect($('#description').val()).toBe('It is derived from it')
      }
    )

    test('Should show the page again, with the results and the new revision, when someone else changed the data asset first (412)', async () => {
      const state = stubRelatedApi({
        results: matches(3),
        answer: () => apiError(412, 'REVISION_MISMATCH')
      })
      const browser = await started()
      state.revision = 8

      const { response, $ } = await browser.post(dataAssetAddress, {
        q: 'match',
        ...chosen()
      })

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(normalise($('.govuk-error-summary__title').text())).toBe(
        'Someone else changed this data asset after you opened this page'
      )
      expect(radiosOf($)).toHaveLength(3)
      expect($('input[name="revision"]').attr('value')).toBe('8')
      expect($('.govuk-radios__input:checked').val()).toBe('DA2111B')
      await expectNoAccessibilityViolations(response.payload)
    })

    test('Should show the refusal page when the data asset was retired after the user opened the page', async () => {
      stubRelatedApi({
        results: matches(3),
        answer: () => fieldErrorAnswer(409, 'RETIRED_IS_READ_ONLY')
      })
      const browser = await started()

      const { response, $ } = await browser.post(dataAssetAddress, {
        q: 'match',
        ...chosen()
      })

      expect(response.statusCode).toBe(statusCodes.conflict)
      expect(normalise($('h1').text())).toBe(
        'You cannot change Example Animal Movements'
      )
    })

    test('Should ask the user to choose how it is related again when the API no longer has the type', async () => {
      stubRelatedApi({
        results: matches(3),
        answer: () => fieldErrorAnswer(404, 'UNKNOWN_CODE')
      })
      const browser = await started()

      const { response, $ } = await browser.post(dataAssetAddress, {
        q: 'match',
        ...chosen()
      })

      expect(response.statusCode).toBe(statusCodes.conflict)
      expect(normalise($('h1').text())).toBe('Choose how it is related again')
    })

    test('Should refuse a POST with no CSRF token, and send nothing', async () => {
      const state = stubRelatedApi({ results: matches(3) })
      const browser = await started()

      const { response } = await browser.post(
        dataAssetAddress,
        { q: 'match', ...chosen() },
        {
          crumb: null
        }
      )

      expect(response.statusCode).toBe(statusCodes.forbidden)
      expect(changes(state)).toHaveLength(0)
    })
  })
})
