import { statusCodes } from '#/server/common/constants/status-codes.js'
import { clearReferenceDataCache } from '#/server/common/helpers/catalogue-api/reference-data.js'
import { createServer } from '#/server/server.js'
import { captureLogs, normalise } from '#/test-helpers/admin.js'
import {
  base,
  dataAssetsPath,
  deprecateAddress,
  deprecationsPath,
  lookedUp,
  refusalAnswer,
  searchResult,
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

/**
 * Deprecating a data asset with a replacement (UI-PAGES.md section 5.14, journeys
 * 2 and 3 criterion 20, MNT-AC-009, and the design review's interim decisions 4,
 * 5 and 7): a GET search on the same address, radios only when it finds
 * something, an identifier that finds its data asset, "No data asset replaces
 * it", and a button of its own to deprecate with no replacement.
 */

const title = 'Example Animal Movements'
const noWords =
  "Enter words from the data asset's title or description, or its identifier"
const selectMessage =
  'Select the data asset that replaces it, or select that none does'
const replacementId = 'DA21111'

describe('Deprecate a data asset (UI-PAGES.md section 5.14)', () => {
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

  /** A published data asset the user may deprecate */
  const published = (permissions = { canDeprecate: true }) =>
    completeDocument({ state: 'PUBLISHED', permissions })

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

  const searchAddress = (words) =>
    `${deprecateAddress}?q=${encodeURIComponent(words)}`

  const posts = () =>
    backendRequests().filter((request) => request.method === 'POST')

  const callsExceptMe = () =>
    backendRequests().filter(
      (request) => new URL(request.url).pathname !== '/v1/me'
    )

  function errorSummaryOf($) {
    return $('.govuk-error-summary__list a')
      .toArray()
      .map((link) => [normalise($(link).text()), $(link).attr('href')])
  }

  function radiosOf($, name = 'replacement') {
    return $(`input[type="radio"][name="${name}"]`)
      .toArray()
      .map((input) => $(input).attr('value'))
  }

  /** Opens the search, then deprecates with the answer, as a browser would */
  async function deprecate(words, fields = {}, { browser } = {}) {
    const user = browser ?? createBrowser(server)
    await user.get(searchAddress(words))
    return user.post(deprecateAddress, {
      q: words,
      ...{ revision: '3', ...fields }
    })
  }

  describe('Before a search (nothing searched yet)', () => {
    test('Should have the heading, the warning and the lifecycle state paragraph, then only a search box, as the GOV.UK search pattern says', async () => {
      stubActionsApi({ document: published() })

      const { response, $ } = await createBrowser(server).get(deprecateAddress)

      expect(response.statusCode).toBe(statusCodes.ok)
      expect($('title').text()).toContain(
        `Deprecate ${title} – Livestock Data Catalogue`
      )
      expect($('h1')).toHaveLength(1)
      expect(normalise($('h1').text())).toBe(`Deprecate ${title}`)
      expect(normalise($('.govuk-warning-text').text())).toContain(
        'Catalogue users will still see this data asset, with a label saying it is being replaced.'
      )
      expect(normalise($('main').text())).toContain(
        'Deprecating a data asset does not change its lifecycle state.'
      )
      expect(
        $('main a:contains("Change its lifecycle state")').attr('href')
      ).toBe(`${base}/status/lifecycle`)
      expect(normalise($('label[for="q"]').text())).toBe(
        'Search for the data asset that replaces it'
      )
      expect(normalise($('#q-hint').text())).toBe(
        'Enter words from its title or description, or its identifier'
      )
      expect($('input[type="radio"]')).toHaveLength(0)
      expect($('.govuk-back-link').attr('href')).toBe(base)
      await expectNoAccessibilityViolations(response.payload)
    })

    test('Should search with a GET form on the same address, with a secondary Search button', async () => {
      stubActionsApi({ document: published() })

      const { $ } = await createBrowser(server).get(deprecateAddress)

      const form = $('form[method="get"]')
      expect(form.attr('action')).toBe(deprecateAddress)
      const button = form.find('button')
      expect(normalise(button.text())).toBe('Search')
      expect(button.hasClass('govuk-button--secondary')).toBe(true)
    })

    test('Should offer to deprecate without a replacement, because a single radio cannot be a choice', async () => {
      stubActionsApi({ document: published() })

      const { $ } = await createBrowser(server).get(deprecateAddress)

      const form = $('main form[method="post"]')
      expect(form).toHaveLength(1)
      expect(form.attr('action')).toBe(deprecateAddress)
      expect(form.find('input[name="crumb"]').attr('value')).toBeTruthy()
      expect(form.find('input[name="revision"]').attr('value')).toBe('3')
      expect(form.find('input[name="replacement"]').attr('value')).toBe('none')
      const button = form.find('button')
      expect(normalise(button.text())).toBe('Deprecate without a replacement')
      expect(button.hasClass('govuk-button--secondary')).toBe(true)
      expect($('button:contains("Deprecate data asset")')).toHaveLength(0)
    })

    test('Should make no search of the API before the user searches', async () => {
      stubActionsApi({ document: published() })

      await createBrowser(server).get(deprecateAddress)

      expect(
        backendRequests().filter(
          (request) => new URL(request.url).pathname === dataAssetsPath
        )
      ).toHaveLength(0)
    })

    test('Should say nothing about what saving does to the catalogue, because the page has its own warning', async () => {
      stubActionsApi({ document: published() })

      const { $ } = await createBrowser(server).get(deprecateAddress)

      expect($('.govuk-inset-text')).toHaveLength(0)
      expect($('.govuk-warning-text')).toHaveLength(1)
    })
  })

  describe('Results (criterion 20)', () => {
    test('Should offer the matches as radios with a legend, an "or" divider and "No data asset replaces it", and the button that names the action', async () => {
      const state = stubActionsApi({
        document: published(),
        results: matches(3)
      })

      const { response, $ } = await createBrowser(server).get(
        searchAddress('movements')
      )

      expect(response.statusCode).toBe(statusCodes.ok)
      expect(state.searches).toEqual([
        { 'filter[search]': 'movements', 'page[size]': '11' }
      ])
      expect(radiosOf($)).toEqual([
        identifierOf(0),
        identifierOf(1),
        identifierOf(2),
        'none'
      ])
      expect(normalise($('legend').text())).toBe(
        'Which data asset replaces it?'
      )
      expect($('legend').hasClass('govuk-fieldset__legend--m')).toBe(true)
      expect($('legend h1')).toHaveLength(0)
      expect($('h1')).toHaveLength(1)
      expect(normalise($('.govuk-radios__divider').text())).toBe('or')
      expect(normalise($('input[value="none"]').siblings('label').text())).toBe(
        'No data asset replaces it'
      )
      expect(
        normalise(
          $(`input[value="${identifierOf(0)}"]`)
            .siblings('label')
            .text()
        )
      ).toBe('Example Match 01')
      expect(
        normalise(
          $(`input[value="${identifierOf(0)}"]`)
            .siblings('.govuk-hint')
            .text()
        )
      ).toBe(identifierOf(0))
      const submit = $('main form[method="post"] button')
      expect(normalise(submit.text())).toBe('Deprecate data asset')
      expect(submit.hasClass('govuk-button--warning')).toBe(false)
      expect(
        $('button:contains("Deprecate without a replacement")')
      ).toHaveLength(0)
      const form = $('form[method="post"]')
      expect(form.attr('action')).toBe(deprecateAddress)
      expect(form.find('input[name="q"][type="hidden"]').attr('value')).toBe(
        'movements'
      )
      await expectNoAccessibilityViolations(response.payload)
    })

    test('Should keep the words in the search box', async () => {
      stubActionsApi({ document: published(), results: matches(2) })

      const { $ } = await createBrowser(server).get(searchAddress('movements'))

      expect($('#q').attr('value')).toBe('movements')
    })

    test('Should never offer the data asset itself, though the API finds it', async () => {
      stubActionsApi({
        document: published(),
        results: [searchResult(identifier, title), ...matches(2)],
        total: 3
      })

      const { $ } = await createBrowser(server).get(searchAddress('movements'))

      expect(radiosOf($)).toEqual([identifierOf(0), identifierOf(1), 'none'])
    })

    test('Should find a published data asset by its identifier, because the API search does not match identifiers', async () => {
      stubActionsApi({
        document: published(),
        lookups: { [replacementId]: lookedUp(replacementId, 'Example Newer') }
      })

      const { $ } = await createBrowser(server).get(
        searchAddress(replacementId)
      )

      expect(radiosOf($)).toEqual([replacementId, 'none'])
      expect(
        normalise(
          $(`input[type="radio"][value="${replacementId}"]`)
            .siblings('label')
            .text()
        )
      ).toBe('Example Newer')
    })

    test('Should find it by its identifier typed in lower case', async () => {
      stubActionsApi({
        document: published(),
        lookups: { [replacementId]: lookedUp(replacementId, 'Example Newer') }
      })

      const { $ } = await createBrowser(server).get(
        searchAddress(replacementId.toLowerCase())
      )

      expect(radiosOf($)).toEqual([replacementId, 'none'])
    })

    test('Should find a deprecated data asset by its identifier, which can replace another', async () => {
      stubActionsApi({
        document: published(),
        lookups: {
          [replacementId]: lookedUp(
            replacementId,
            'Example Older',
            'DEPRECATED'
          )
        }
      })

      const { $ } = await createBrowser(server).get(
        searchAddress(replacementId)
      )

      expect(radiosOf($)).toEqual([replacementId, 'none'])
    })

    test.each(['DRAFT', 'RETIRED'])(
      'Should not offer a %s data asset the user manages and finds by its identifier, because it cannot replace another (INVALID_REPLACEMENT)',
      async (state) => {
        stubActionsApi({
          document: published(),
          lookups: {
            [replacementId]: lookedUp(replacementId, 'Example', state)
          }
        })

        const { $ } = await createBrowser(server).get(
          searchAddress(replacementId)
        )

        expect(radiosOf($)).toEqual([])
        expect(normalise($('main').text())).toContain(
          `No data assets match “${replacementId}”.`
        )
      }
    )

    test('Should not find the data asset itself by its identifier', async () => {
      stubActionsApi({ document: published() })

      const { $ } = await createBrowser(server).get(searchAddress(identifier))

      expect(radiosOf($)).toEqual([])
      expect(normalise($('main').text())).toContain(
        `No data assets match “${identifier}”.`
      )
    })

    test('Should show an identifier the user cannot see as no match', async () => {
      stubActionsApi({ document: published() })

      const { $ } = await createBrowser(server).get(
        searchAddress(replacementId)
      )

      expect(radiosOf($)).toEqual([])
      expect(normalise($('main').text())).toContain('No data assets match')
    })
  })

  describe('No matches', () => {
    test('Should say so with the words, show no radios, and still offer to deprecate without a replacement', async () => {
      stubActionsApi({ document: published(), results: [] })

      const { response, $ } = await createBrowser(server).get(
        searchAddress('nothing like it')
      )

      expect(response.statusCode).toBe(statusCodes.ok)
      expect(normalise($('main').text())).toContain(
        'No data assets match “nothing like it”. Check the spelling or try other words.'
      )
      expect($('input[type="radio"]')).toHaveLength(0)
      expect(normalise($('main form[method="post"] button').text())).toBe(
        'Deprecate without a replacement'
      )
      expect($('#q').attr('value')).toBe('nothing like it')
      await expectNoAccessibilityViolations(response.payload)
    })
  })

  describe('More than 10 matches', () => {
    test('Should show the first 10, say how many there are and ask for a narrower search, with no 11th radio', async () => {
      stubActionsApi({
        document: published(),
        results: matches(11),
        total: 25
      })

      const { response, $ } = await createBrowser(server).get(
        searchAddress('movements')
      )

      expect(normalise($('main h2').text())).toBe('Refine your search')
      expect(normalise($('main').text())).toContain(
        'Showing the first 10 of 25 matches. Add more words to narrow your search.'
      )
      expect(radiosOf($)).toHaveLength(11)
      expect(radiosOf($).slice(0, 10)).toEqual(
        Array.from({ length: 10 }, (_unused, index) => identifierOf(index))
      )
      expect(radiosOf($).at(-1)).toBe('none')
      await expectNoAccessibilityViolations(response.payload)
    })
  })

  describe('Searching with no words', () => {
    test('Should give an error on the search box and in the summary, with status 400, and no radios', async () => {
      stubActionsApi({ document: published() })

      const { response, $ } = await createBrowser(server).get(searchAddress(''))

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect($('title').text()).toContain(
        `Error: Deprecate ${title} – Livestock Data Catalogue`
      )
      expect(errorSummaryOf($)).toEqual([[noWords, '#q']])
      expect(normalise($('#q-error').text())).toContain(noWords)
      expect($('input[type="radio"]')).toHaveLength(0)
      await expectNoAccessibilityViolations(response.payload)
    })

    test('Should say search words over 100 characters are too long', async () => {
      stubActionsApi({ document: published() })

      const { response, $ } = await createBrowser(server).get(
        searchAddress('x'.repeat(101))
      )

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(errorSummaryOf($)[0][0]).toBe(
        'Search terms must be 100 characters or fewer'
      )
    })

    test('Should keep the search words out of every log', async () => {
      stubActionsApi({ document: published(), results: matches(2) })

      await deprecate('very-private-words', { replacement: identifierOf(0) })

      expect(logs.text()).not.toContain('very-private-words')
    })
  })

  describe('Deprecating (criterion 20)', () => {
    test('Should deprecate with the replacement the user chose, with the revision the page was opened at, and go to the outcome page with nothing in the address', async () => {
      const state = stubActionsApi({
        document: published(),
        results: matches(3),
        revision: 6
      })
      const browser = createBrowser(server)
      const opened = await browser.get(searchAddress('movements'))

      const { response } = await browser.post(deprecateAddress, {
        q: 'movements',
        ...{
          revision: opened.$('input[name="revision"]').attr('value'),
          replacement: identifierOf(1)
        }
      })

      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(response.headers.location).toBe(`${base}/deprecated`)
      expect(state.requests).toEqual([
        {
          method: 'POST',
          path: deprecationsPath,
          ifMatch: '"6"',
          document: {
            data: {
              type: 'deprecations',
              relationships: {
                replacement: {
                  data: { type: 'dataAssets', id: identifierOf(1) }
                }
              }
            }
          }
        }
      ])
    })

    test('Should deprecate with no replacement when the user chooses "No data asset replaces it"', async () => {
      const state = stubActionsApi({
        document: published(),
        results: matches(3)
      })

      const { response } = await deprecate('movements', { replacement: 'none' })

      expect(response.headers.location).toBe(`${base}/deprecated`)
      expect(state.requests[0].document).toEqual({
        data: {
          type: 'deprecations',
          relationships: { replacement: { data: null } }
        }
      })
    })

    test('Should deprecate with no replacement from the button of its own, before a search', async () => {
      const state = stubActionsApi({ document: published() })
      const browser = createBrowser(server)
      const opened = await browser.get(deprecateAddress)
      const form = opened.$('form[method="post"]')

      const { response } = await browser.post(form.attr('action'), {
        revision: form.find('input[name="revision"]').attr('value'),
        replacement: form.find('input[name="replacement"]').attr('value')
      })

      expect(response.headers.location).toBe(`${base}/deprecated`)
      expect(state.requests[0].document.data.relationships).toEqual({
        replacement: { data: null }
      })
    })

    test('Should never send the lifecycle state, a publication state or anything the page does not ask', async () => {
      const state = stubActionsApi({
        document: published(),
        results: matches(2)
      })

      await deprecate('movements', { replacement: identifierOf(0) })

      expect(JSON.stringify(state.requests[0].document)).not.toMatch(
        /lifecycleState|publicationState|DEPRECATED/
      )
    })

    test('Should log the change history entry and the data asset by identifier only', async () => {
      stubActionsApi({ document: published(), results: matches(2) })

      await deprecate('movements', { replacement: identifierOf(0) })

      const saved = logs.entries.find(({ args }) =>
        JSON.stringify(args).includes('data-asset-deprecated')
      )
      expect(saved.level).toBe('info')
      expect(saved.args[0].record).toEqual({
        type: 'dataAssetChanges',
        id: '00000000-0000-4000-8000-000000000901',
        dataAsset: identifier
      })
      expect(logs.text()).not.toContain('Example Match')
      expect(logs.text()).not.toContain(title)
    })
  })

  describe('Mistakes and refusals', () => {
    test('Should ask the user to choose when they send no answer, with the results shown again', async () => {
      stubActionsApi({ document: published(), results: matches(3) })

      const { response, $ } = await deprecate('movements', {})

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect($('title').text()).toContain(`Error: Deprecate ${title}`)
      expect(errorSummaryOf($)).toEqual([[selectMessage, '#replacement']])
      expect(normalise($('.govuk-error-message').text())).toContain(
        selectMessage
      )
      expect(radiosOf($)).toHaveLength(4)
      expect(posts()).toHaveLength(0)
      await expectNoAccessibilityViolations(response.payload)
    })

    test('Should refuse a replacement the search did not offer, and send nothing', async () => {
      stubActionsApi({ document: published(), results: matches(3) })

      const { response, $ } = await deprecate('movements', {
        replacement: 'DA99999'
      })

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(errorSummaryOf($)).toEqual([[selectMessage, '#replacement']])
      expect(posts()).toHaveLength(0)
    })

    test.each([
      ['INVALID_REPLACEMENT', 422],
      ['UNKNOWN_DATA_ASSET', 404]
    ])('Should say the same when the API says %s', async (code, status) => {
      stubActionsApi({
        document: published(),
        results: matches(3),
        answer: () =>
          fieldErrorAnswer(status, code, '/data/relationships/replacement')
      })

      const { response, $ } = await deprecate('movements', {
        replacement: identifierOf(0)
      })

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(errorSummaryOf($)).toEqual([[selectMessage, '#replacement']])
    })

    test('Should say the data asset has too many related resources for a replacement when the API says the list is full', async () => {
      stubActionsApi({
        document: published(),
        results: matches(3),
        answer: () => refusalAnswer(409, 'LIST_FULL')
      })

      const { response, $ } = await deprecate('movements', {
        replacement: identifierOf(0)
      })

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(errorSummaryOf($)[0][0]).toContain(
        'too many related resources to name a replacement'
      )
    })

    test('Should show a page, not an error message, when someone else deprecated it first, and say what it is now', async () => {
      const state = stubActionsApi({
        document: published(),
        results: matches(3),
        answer: (_request, current) => {
          current.document = completeDocument({ state: 'DEPRECATED' })
          return refusalAnswer(409, 'INVALID_STATE_CHANGE')
        }
      })

      const { response, $ } = await deprecate('movements', {
        replacement: identifierOf(0)
      })

      expect(response.statusCode).toBe(statusCodes.conflict)
      expect($('title').text()).toContain(`You cannot deprecate ${title}`)
      expect(normalise($('h1').text())).toBe(`You cannot deprecate ${title}`)
      expect(normalise($('main').text())).toContain(
        'Someone may have changed it since you opened the page. It is now Deprecated.'
      )
      expect($('main a:contains("Return to")').attr('href')).toBe(base)
      expect($('.govuk-error-summary')).toHaveLength(0)
      expect(state.requests).toHaveLength(1)
      await expectNoAccessibilityViolations(response.payload)
    })

    test('Should show a page, never the form again, and say what it is now, when someone else changed it first (412)', async () => {
      stubActionsApi({
        document: published(),
        results: matches(3),
        answer: (_request, current) => {
          current.document = completeDocument({ state: 'DEPRECATED' })
          return apiError(412, 'REVISION_MISMATCH')
        }
      })

      const { response, $ } = await deprecate('movements', {
        replacement: identifierOf(0)
      })

      expect(response.statusCode).toBe(statusCodes.conflict)
      expect($('title').text()).toContain(`You cannot deprecate ${title}`)
      expect(normalise($('h1').text())).toBe(`You cannot deprecate ${title}`)
      expect(normalise($('main').text())).toContain(
        'Someone may have changed it since you opened the page. It is now Deprecated.'
      )
      expect($('main a:contains("Return to")').attr('href')).toBe(base)
      expect($('main form')).toHaveLength(0)
      expect($('.govuk-error-summary')).toHaveLength(0)
      await expectNoAccessibilityViolations(response.payload)
    })

    test('Should say the answer may not have been saved when the API did not answer', async () => {
      stubActionsApi({
        document: published(),
        results: matches(3),
        answer: () => apiError(503, 'UNEXPECTED')
      })

      const { response, $ } = await deprecate('movements', {
        replacement: identifierOf(0)
      })

      expect(response.statusCode).toBe(statusCodes.serviceUnavailable)
      expect(normalise($('main').text())).toContain(
        `Your answer may not have been saved. Return to ${title} and check it before you try again.`
      )
    })

    test('Should refuse a replacement when the words the results came from are not sent, because nothing was offered', async () => {
      const state = stubActionsApi({
        document: published(),
        results: matches(3)
      })
      const browser = createBrowser(server)
      await browser.get(searchAddress('movements'))

      const { response, $ } = await browser.post(deprecateAddress, {
        revision: '3',
        replacement: identifierOf(0)
      })

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(errorSummaryOf($)).toEqual([[selectMessage, '#replacement']])
      expect(state.requests).toHaveLength(0)
    })

    test('Should refuse the words sent more than once, as a form the page does not have', async () => {
      const state = stubActionsApi({
        document: published(),
        results: matches(3)
      })
      const browser = createBrowser(server)
      await browser.get(searchAddress('movements'))

      const { response } = await browser.post(deprecateAddress, {
        revision: '3',
        q: ['movements', 'other'],
        replacement: identifierOf(0)
      })

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(logs.text()).toContain('form-refused')
      expect(state.requests).toHaveLength(0)
    })

    test('Should keep the search words out of every address that changes anything, and out of every log', async () => {
      const state = stubActionsApi({
        document: published(),
        results: matches(2)
      })
      const browser = createBrowser(server)
      await browser.get(searchAddress('private-words'))

      const { response } = await browser.post(deprecateAddress, {
        q: 'private-words',
        revision: '3',
        replacement: identifierOf(0)
      })

      expect(response.headers.location).not.toContain('private')
      expect(state.requests).toHaveLength(1)
      expect(
        backendRequests()
          .filter((request) => request.method === 'POST')
          .map((request) => request.url)
          .join(' ')
      ).not.toContain('private')
      expect(logs.text()).not.toContain('private-words')
    })

    test('Should show the problem page when the search cannot be made', async () => {
      stubActionsApi({
        document: published(),
        overrides: {
          [`GET ${dataAssetsPath}`]: () => apiError(500, 'UNEXPECTED')
        }
      })

      const { response, $ } = await createBrowser(server).get(
        searchAddress('movements')
      )

      expect(response.statusCode).toBe(statusCodes.serviceUnavailable)
      expect(normalise($('h1').text())).toBe(
        'Sorry, there is a problem with the service'
      )
    })
  })

  describe('Who can use it', () => {
    test.each([
      [
        'a draft',
        completeDocument({
          state: 'DRAFT',
          permissions: { canDeprecate: false }
        })
      ],
      [
        'a deprecated data asset',
        completeDocument({
          state: 'DEPRECATED',
          permissions: { canDeprecate: false }
        })
      ],
      ['a retired data asset', completeDocument({ state: 'RETIRED' })]
    ])(
      'Should show "Page not found" for %s, which cannot be deprecated',
      async (_name, document) => {
        stubActionsApi({ document })

        const { response, $ } =
          await createBrowser(server).get(deprecateAddress)

        expect(response.statusCode).toBe(statusCodes.notFound)
        expect(normalise($('h1').text())).toBe('Page not found')
      }
    )

    test('Should show "Page not found" when the user may not deprecate it, though they manage it', async () => {
      stubActionsApi({ document: published({ canDeprecate: false }) })

      const { response } = await createBrowser(server).get(deprecateAddress)

      expect(response.statusCode).toBe(statusCodes.notFound)
    })

    test('Should send a save for a data asset that cannot be deprecated now to the API, whose refusal is the page, because someone else may have changed it', async () => {
      const state = stubActionsApi({
        document: completeDocument({
          state: 'DRAFT',
          permissions: { canDeprecate: false }
        }),
        answer: () => refusalAnswer(409, 'INVALID_STATE_CHANGE')
      })

      const browser = createBrowser(server)
      // The page itself is "Page not found", so the form comes from elsewhere
      await browser.get(base)
      const { response, $ } = await browser.post(deprecateAddress, {
        revision: '3',
        replacement: 'none'
      })

      expect(response.statusCode).toBe(statusCodes.conflict)
      expect(normalise($('h1').text())).toBe(`You cannot deprecate ${title}`)
      expect(state.requests).toHaveLength(1)
    })

    test('Should say a data asset retired meanwhile cannot be changed, on a save', async () => {
      const state = stubActionsApi({
        document: completeDocument({ state: 'RETIRED' })
      })

      const browser = createBrowser(server)
      await browser.get(base)
      const { response, $ } = await browser.post(deprecateAddress, {
        revision: '3',
        replacement: 'none'
      })

      expect(response.statusCode).toBe(statusCodes.conflict)
      expect(normalise($('h1').text())).toBe(`You cannot change ${title}`)
      expect(state.requests).toHaveLength(0)
    })

    test('Should show a catalogue user "Page not found" on GET and POST, and read nothing', async () => {
      stubActionsApi({ roles: ['CatalogueUser'], document: published() })
      const browser = createBrowser(server)

      const get = await browser.get(searchAddress('movements'))
      const post = await browser.post(deprecateAddress, {
        revision: '3',
        replacement: 'none'
      })

      expect(get.response.statusCode).toBe(statusCodes.notFound)
      expect(post.response.statusCode).toBe(statusCodes.notFound)
      expect(callsExceptMe()).toHaveLength(0)
    })

    test('Should show "Page not found" on GET and POST for a data asset the user does not manage', async () => {
      stubActionsApi({
        document: published({ canManage: false, canDeprecate: true })
      })
      const browser = createBrowser(server)

      const get = await browser.get(deprecateAddress)
      const post = await browser.post(deprecateAddress, {
        revision: '3',
        replacement: 'none'
      })

      expect(get.response.statusCode).toBe(statusCodes.notFound)
      expect(post.response.statusCode).toBe(statusCodes.notFound)
      expect(posts()).toHaveLength(0)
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

        const { response } = await createBrowser(server).get(deprecateAddress)

        expect(response.statusCode).toBe(statusCodes.notFound)
      }
    )

    test('Should let an administrator who manages the data asset deprecate it', async () => {
      const state = stubActionsApi({
        roles: ['Administrator'],
        document: published()
      })

      const { response } = await deprecate('movements', { replacement: 'none' })

      expect(response.headers.location).toBe(`${base}/deprecated`)
      expect(state.requests).toHaveLength(1)
    })

    test('Should send someone who is not signed in to sign in on GET, without the words they searched for, and say the answer was not saved on POST', async () => {
      stubActionsApi({ document: published() })
      const browser = createBrowser(server, null)

      const get = await browser.get(searchAddress('private words'))
      const post = await browser.post(deprecateAddress, {})

      expect([statusCodes.found, statusCodes.seeOther]).toContain(
        get.response.statusCode
      )
      expect(get.response.headers.location).toContain('/auth/sign-in')
      expect(get.response.headers.location).not.toContain('private')
      expect(post.response.statusCode).toBe(statusCodes.unauthorized)
      expect(post.$('main h1 + p').text()).toContain(
        'We did not save your answer.'
      )
      expect(callsExceptMe()).toHaveLength(0)
    })

    test('Should refuse a POST with no CSRF token, and send nothing', async () => {
      const state = stubActionsApi({ document: published() })
      const browser = createBrowser(server)
      await browser.get(deprecateAddress)

      const { response } = await browser.post(
        deprecateAddress,
        { revision: '3', replacement: 'none' },
        { crumb: null }
      )

      expect(response.statusCode).toBe(statusCodes.forbidden)
      expect(state.requests).toHaveLength(0)
    })

    test('Should refuse a form with a field the page does not have, and send nothing', async () => {
      const state = stubActionsApi({ document: published() })

      const { response } = await deprecate('movements', {
        replacement: 'none',
        lifecycleState: 'RETIRED'
      })

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(logs.text()).toContain('form-refused')
      expect(state.requests).toHaveLength(0)
    })
  })
})
