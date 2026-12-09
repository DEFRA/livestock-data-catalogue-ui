import { config } from '#/config/config.js'
import { statusCodes } from '#/server/common/constants/status-codes.js'
import { clearReferenceDataCache } from '#/server/common/helpers/catalogue-api/reference-data.js'
import { createServer } from '#/server/server.js'
import {
  administratorHandlers,
  captureLogs,
  normalise
} from '#/test-helpers/admin.js'
import { expectNoAccessibilityViolations } from '#/test-helpers/axe.js'
import { createBrowser } from '#/test-helpers/browser.js'
import { backendRequests, stubBackend } from '#/test-helpers/catalogue-api.js'
import { apiError, queryOf } from '#/test-helpers/catalogue-stubs.js'
import {
  directoryAnswer,
  directoryUserResource,
  fieldErrorAnswer,
  ids,
  listAnswer,
  organisationResource,
  resourceAnswer
} from '#/test-helpers/records.js'
import { personResource } from '#/test-helpers/records.js'

const findAddress = '/admin/people/find'
const resultsAddress = '/admin/people/find/results'
const registerAddress = '/admin/people/register'
const registeredAddress = '/admin/people/registered'
const searchPath = '/v1/directory-users/searches'
const problemTitle = 'Sorry, there is a problem with the service'
const created = 201
const personName = 'Distinctive Person'
const objectId = 'aaaaaaaa-0000-4000-8000-000000000002'
const otherObjectId = 'aaaaaaaa-0000-4000-8000-000000000003'
const directoryMessage =
  'We could not reach Microsoft Entra ID. Nobody has been registered. Try again later.'
const maxMatches = 25

const found = directoryUserResource({
  id: objectId,
  name: personName,
  email: 'distinctive.person@example.gov.uk'
})
const alsoFound = directoryUserResource({
  id: otherObjectId,
  name: personName,
  email: 'distinctive.person.two@example.gov.uk'
})

describe('Register a person from Microsoft Entra ID (S03)', () => {
  let server
  let logs
  let searchBody
  let registered

  beforeAll(async () => {
    server = await createServer()
    logs = captureLogs(server)
    await server.initialize()
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  function stubApi(overrides = {}) {
    stubBackend(
      administratorHandlers({
        'GET /v1/organisations': () =>
          listAnswer([
            organisationResource({
              id: ids.department,
              name: 'Example Department',
              typeCode: 'GOVERNMENT_DEPARTMENT',
              parent: null
            }),
            organisationResource({ id: ids.agency, name: 'Example Agency' })
          ]),
        [`POST ${searchPath}`]: async (request) => {
          searchBody = await request.json()
          return directoryAnswer([found, alsoFound])
        },
        'POST /v1/people': async (request) => {
          registered = await request.json()
          return resourceAnswer(personResource(), 1, created)
        },
        ...overrides
      })
    )
  }

  beforeEach(() => {
    searchBody = undefined
    registered = undefined
    logs.clear()
    clearReferenceDataCache()
    stubApi()
  })

  function registrations() {
    return backendRequests().filter(
      (request) =>
        request.method === 'POST' &&
        new URL(request.url).pathname === '/v1/people'
    )
  }

  function errorSummaryOf($) {
    return $('.govuk-error-summary__list a')
      .toArray()
      .map((link) => [normalise($(link).text()), $(link).attr('href')])
  }

  /** A browser that has searched for a person */
  async function searched(name = 'Distinctive') {
    const browser = createBrowser(server)
    await browser.get(findAddress)
    const result = await browser.post(findAddress, { name })
    return { browser, ...result }
  }

  /**
   * A browser that has searched for a person and chosen one. Its forms to
   * register carry the hidden field the register page carries, with the person
   * the page was made for (a test can send another in `fields`).
   */
  async function chosen(choice = objectId) {
    const { browser } = await searched()
    await browser.get(resultsAddress)
    await browser.post(resultsAddress, { entraObjectId: choice })
    const post = browser.post
    browser.post = (url, fields = {}, options) => {
      if (url !== registerAddress) {
        return post(url, fields, options)
      }
      // `entraObjectId: null` sends a form with no hidden field
      const { entraObjectId, ...rest } = { entraObjectId: choice, ...fields }
      return post(
        url,
        entraObjectId === null ? rest : { entraObjectId, ...rest },
        options
      )
    }
    return browser
  }

  describe('Find a person in Microsoft Entra ID', () => {
    test('Should ask for their name, with the hint, as the page heading', async () => {
      const browser = createBrowser(server)
      const { response, $ } = await browser.get(findAddress)

      expect(response.statusCode).toBe(statusCodes.ok)
      expect($('title').text()).toContain(
        'Find a person in Microsoft Entra ID – Livestock Data Catalogue'
      )
      expect($('h1')).toHaveLength(1)
      expect(normalise($('h1 label').text())).toBe(
        'Find a person in Microsoft Entra ID'
      )
      expect(normalise($('.govuk-hint').text())).toBe(
        'Enter at least 2 characters of their name'
      )
      const input = $('input[name="name"]')
      expect(input.attr('autocomplete')).toBe('off')
      expect(input.attr('spellcheck')).toBe('false')
      expect(input.attr('required')).toBeUndefined()
      expect(normalise($('main button.govuk-button').text())).toBe('Continue')
      expect($('.govuk-back-link').attr('href')).toBe('/admin/people')
    })

    test('Should send the name in a POST form with the CSRF token, never in the address', async () => {
      const browser = createBrowser(server)
      const { $ } = await browser.get(findAddress)

      const form = $('main form')
      expect(form.attr('method')).toBe('post')
      expect(form.attr('action')).toBe(findAddress)
      expect(form.attr('novalidate')).toBeDefined()
      expect(form.find('input[name="crumb"]').attr('value')).toBe(
        browser.jar.crumb
      )
    })

    test('Should not show a name from an earlier search', async () => {
      const { browser } = await searched('Distinctive')

      const { $ } = await browser.get(findAddress)

      expect($('input[name="name"]').attr('value')).toBe('')
    })

    test('Should have no accessibility problems', async () => {
      const { response } = await createBrowser(server).get(findAddress)

      await expectNoAccessibilityViolations(response.payload)
    })

    test('Should search Microsoft Entra ID with the name in the body of a POST, and go to the results', async () => {
      const { response } = await searched('  Distinctive  ')

      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(response.headers.location).toBe(resultsAddress)
      expect(searchBody).toEqual({
        data: {
          type: 'directoryUserSearches',
          attributes: { searchText: 'Distinctive' }
        }
      })
      const call = backendRequests().find(
        (request) => new URL(request.url).pathname === searchPath
      )
      expect(call.method).toBe('POST')
      expect(call.url).not.toContain('Distinctive')
      expect(new URL(call.url).search).toBe('')
    })

    test('Should read the name as Unicode NFC, as the API does', async () => {
      await searched('Cafe\u0301')

      expect(searchBody.data.attributes.searchText).toBe('Café')
    })

    test.each([
      ['2 characters', 'Jo'],
      ['100 characters', 'a'.repeat(100)],
      ['letters with accents', 'Zoë Ó Briain'],
      ['an apostrophe, a full stop and a hyphen', "O'Neil-Smith Jr."]
    ])('Should accept %s', async (_name, name) => {
      const { response } = await searched(name)

      expect(response.statusCode).toBe(statusCodes.seeOther)
    })

    test.each([
      ['no name', '', 'Enter their name'],
      ['a name of only spaces', '    ', 'Enter their name'],
      ['1 character', 'J', 'Enter at least 2 characters of their name'],
      [
        '1 character and spaces',
        '   J   ',
        'Enter at least 2 characters of their name'
      ],
      [
        '101 characters',
        'a'.repeat(101),
        'Name must be 100 characters or fewer'
      ],
      [
        'characters the directory search does not accept',
        'Smith<script>',
        'Name must only include letters, numbers, spaces, apostrophes, full stops and hyphens'
      ],
      [
        'a semicolon',
        'a; b',
        'Name must only include letters, numbers, spaces, apostrophes, full stops and hyphens'
      ]
    ])(
      'Should show the GOV.UK error pattern for %s, and search nothing',
      async (_name, name, message) => {
        const { response, $ } = await searched(name)

        expect(response.statusCode).toBe(statusCodes.badRequest)
        expect($('title').text()).toContain(
          'Error: Find a person in Microsoft Entra ID'
        )
        expect(normalise($('.govuk-error-summary__title').text())).toBe(
          'There is a problem'
        )
        expect(errorSummaryOf($)).toEqual([[message, '#name']])
        expect(normalise($('#name-error').text())).toBe(`Error: ${message}`)
        expect(searchBody).toBeUndefined()
      }
    )

    test('Should keep what was typed', async () => {
      const { $ } = await searched('J')

      expect($('input[name="name"]').attr('value')).toBe('J')
    })

    test('Should ask for their name when the form has none at all', async () => {
      const browser = createBrowser(server)
      await browser.get(findAddress)

      const { response, $ } = await browser.post(findAddress, {})

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(errorSummaryOf($)).toEqual([['Enter their name', '#name']])
      expect(searchBody).toBeUndefined()
    })

    test('Should write what was typed back as text, never as markup', async () => {
      const { response } = await searched('"><script>alert(1)</script>')

      expect(response.payload).not.toContain('<script>alert(1)')
    })

    test('Should have no accessibility problems with an error', async () => {
      const { response } = await searched('J')

      await expectNoAccessibilityViolations(response.payload)
    })

    test.each([
      [
        'SEARCH_TERMS_TOO_SHORT',
        400,
        'Enter at least 2 characters of their name'
      ],
      ['SEARCH_TERMS_TOO_LONG', 400, 'Name must be 100 characters or fewer'],
      [
        'INVALID_FORMAT',
        400,
        'Name must only include letters, numbers, spaces, apostrophes, full stops and hyphens'
      ],
      ['REQUIRED', 400, 'Enter their name']
    ])(
      'Should show %s from the API on the name',
      async (code, status, message) => {
        stubApi({
          [`POST ${searchPath}`]: () =>
            fieldErrorAnswer(status, code, '/data/attributes/searchText')
        })

        const { response, $ } = await searched('Distinctive')

        expect(response.statusCode).toBe(statusCodes.badRequest)
        expect(errorSummaryOf($)).toEqual([[message, '#name']])
        expect($('input[name="name"]').attr('value')).toBe('Distinctive')
      }
    )

    test('Should show the problem page, saying nobody has been registered, when the directory is unavailable', async () => {
      stubApi({
        [`POST ${searchPath}`]: () => apiError(503, 'DIRECTORY_UNAVAILABLE')
      })

      const { response, $ } = await searched('Distinctive')

      expect(response.statusCode).toBe(statusCodes.serviceUnavailable)
      expect(normalise($('h1').text())).toBe(problemTitle)
      expect(normalise($('main p.govuk-body').first().text())).toBe(
        directoryMessage
      )
      expect(registrations()).toHaveLength(0)
    })

    test.each([
      [
        'the API failing',
        () => apiError(500, 'UNEXPECTED'),
        statusCodes.serviceUnavailable
      ],
      [
        'a code the UI never sends',
        () => fieldErrorAnswer(400, 'INVALID_DOCUMENT'),
        statusCodes.internalServerError
      ],
      [
        'too many requests',
        () => apiError(429, 'TOO_MANY_REQUESTS'),
        statusCodes.tooManyRequests
      ]
    ])('Should show the problem page for %s', async (_name, answer, status) => {
      stubApi({ [`POST ${searchPath}`]: answer })

      const { response, $ } = await searched('Distinctive')

      expect(response.statusCode).toBe(status)
      expect(normalise($('h1').text())).toBe(problemTitle)
      expect(normalise($('main').text())).not.toContain(directoryMessage)
    })

    test('Should refuse more than 25 people from the API, which the contract does not allow', async () => {
      stubApi({
        [`POST ${searchPath}`]: () =>
          directoryAnswer(
            Array.from({ length: maxMatches + 1 }, (_, index) =>
              directoryUserResource({
                id: `aaaaaaaa-0000-4000-8000-0000000001${String(index).padStart(2, '0')}`
              })
            )
          )
      })

      const { response } = await searched('Distinctive')

      expect(response.statusCode).toBe(statusCodes.badGateway)
    })
  })

  describe('Choose the person', () => {
    test('Should send the user to search when there is no search', async () => {
      const { response } = await createBrowser(server).get(resultsAddress)

      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(response.headers.location).toBe(findAddress)
    })

    test('Should show each match with their name as the label and their email address as the hint', async () => {
      const { browser } = await searched()

      const { response, $ } = await browser.get(resultsAddress)

      expect(response.statusCode).toBe(statusCodes.ok)
      expect($('title').text()).toContain(
        'Choose the person – Livestock Data Catalogue'
      )
      expect($('h1')).toHaveLength(1)
      expect(normalise($('h1').text())).toBe('Choose the person')
      const radios = $('input[name="entraObjectId"]')
      expect(radios).toHaveLength(2)
      expect(radios.first().attr('value')).toBe(objectId)
      const first = $(`label[for="${radios.first().attr('id')}"]`)
      expect(normalise(first.text())).toBe(personName)
      expect(
        normalise($(`#${radios.first().attr('id')}-item-hint`).text())
      ).toBe('distinctive.person@example.gov.uk')
      expect(
        normalise($(`#${radios.last().attr('id')}-item-hint`).text())
      ).toBe('distinctive.person.two@example.gov.uk')
      expect($('input[name="entraObjectId"]:checked')).toHaveLength(0)
      expect(normalise($('main button.govuk-button').text())).toBe('Continue')
      expect($('main form').attr('method')).toBe('post')
      expect($('main form').attr('action')).toBe(resultsAddress)
      expect($('.govuk-back-link').attr('href')).toBe(findAddress)
      expect($('main').text()).not.toContain('Only the first')
    })

    test('Should keep the people found out of the address, and the page out of the log', async () => {
      const { browser } = await searched()

      await browser.get(resultsAddress)

      expect(logs.text()).not.toContain(personName)
      expect(logs.text()).not.toContain('distinctive.person')
    })

    test('Should ask for more of the name when the API returns its limit of 25', async () => {
      const everyone = Array.from({ length: maxMatches }, (_, index) =>
        directoryUserResource({
          id: `aaaaaaaa-0000-4000-8000-0000000002${String(index).padStart(2, '0')}`,
          name: `Match ${index + 1}`,
          email: `match.${index + 1}@example.gov.uk`
        })
      )
      stubApi({ [`POST ${searchPath}`]: () => directoryAnswer(everyone) })
      const { browser } = await searched()

      const { $ } = await browser.get(resultsAddress)

      expect($('input[name="entraObjectId"]')).toHaveLength(maxMatches)
      expect(normalise($('.govuk-inset-text').text())).toBe(
        'Only the first 25 matches are shown. If the person is not listed, search again with more of their name.'
      )
    })

    test('Should show a match with no email address without a hint', async () => {
      stubApi({
        [`POST ${searchPath}`]: () =>
          directoryAnswer([
            directoryUserResource({
              id: objectId,
              name: 'No Email',
              email: null
            })
          ])
      })
      const { browser } = await searched()

      const { $ } = await browser.get(resultsAddress)

      expect($('.govuk-radios__hint')).toHaveLength(0)
    })

    test('Should say nobody matches, with a link to search again, when nobody was found', async () => {
      stubApi({ [`POST ${searchPath}`]: () => directoryAnswer([]) })
      const { browser } = await searched('Nobody Here')

      const { response, $ } = await browser.get(resultsAddress)

      expect(response.statusCode).toBe(statusCodes.ok)
      expect($('title').text()).toContain(
        'No matches – Livestock Data Catalogue'
      )
      expect($('h1')).toHaveLength(1)
      expect(normalise($('h1').text())).toBe('No matches')
      expect(normalise($('main p').first().text())).toBe(
        'Nobody in Microsoft Entra ID matches Nobody Here.'
      )
      expect($('main a[href="/admin/people/find"]').text()).toContain(
        'Search again'
      )
      expect($('input[name="entraObjectId"]')).toHaveLength(0)
      expect($('.govuk-error-summary')).toHaveLength(0)
    })

    test('Should write names as text, never as markup', async () => {
      stubApi({
        [`POST ${searchPath}`]: () =>
          directoryAnswer([
            directoryUserResource({
              id: objectId,
              name: '<script>alert(1)</script>'
            })
          ])
      })
      const { browser } = await searched()

      const { response } = await browser.get(resultsAddress)

      expect(response.payload).not.toContain('<script>alert(1)')
    })

    test('Should have no accessibility problems, with matches, with none and with an error', async () => {
      const { browser } = await searched()
      const matches = await browser.get(resultsAddress)
      const withError = await browser.post(resultsAddress, {})
      stubApi({ [`POST ${searchPath}`]: () => directoryAnswer([]) })
      const none = await (await searched('Nobody')).browser.get(resultsAddress)

      await expectNoAccessibilityViolations(matches.response.payload)
      await expectNoAccessibilityViolations(withError.response.payload)
      await expectNoAccessibilityViolations(none.response.payload)
    })

    test('Should go on to the organisation when a match is chosen', async () => {
      const { browser } = await searched()
      await browser.get(resultsAddress)

      const { response } = await browser.post(resultsAddress, {
        entraObjectId: otherObjectId
      })

      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(response.headers.location).toBe(registerAddress)
    })

    test.each([
      ['nobody chosen', {}],
      ['nobody chosen, with an empty answer', { entraObjectId: '' }],
      [
        'someone who was not found',
        { entraObjectId: 'aaaaaaaa-0000-4000-8000-0000000009ff' }
      ],
      ['something that is not an Object ID', { entraObjectId: 'someone' }]
    ])('Should show "Select the person" for %s', async (_name, answers) => {
      const { browser } = await searched()
      await browser.get(resultsAddress)

      const { response, $ } = await browser.post(resultsAddress, answers)

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect($('title').text()).toContain('Error: Choose the person')
      expect(errorSummaryOf($)).toEqual([
        ['Select the person', '#entraObjectId']
      ])
      expect(normalise($('#entraObjectId-error').text())).toBe(
        'Error: Select the person'
      )
      expect($('input[name="entraObjectId"]')).toHaveLength(2)
    })

    test('Should refuse a field the page does not have', async () => {
      const { browser } = await searched()
      await browser.get(resultsAddress)

      const { response } = await browser.post(resultsAddress, {
        entraObjectId: objectId,
        organisation: ids.agency
      })

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(logs.text()).toContain('form-refused')
    })

    test('Should send the user to search when the form is sent with no search', async () => {
      const browser = createBrowser(server)
      await browser.get(findAddress)

      const { response } = await browser.post(resultsAddress, {
        entraObjectId: objectId
      })

      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(response.headers.location).toBe(findAddress)
    })

    test('Should send the user to search when the search found nobody', async () => {
      stubApi({ [`POST ${searchPath}`]: () => directoryAnswer([]) })
      const { browser } = await searched()

      const { response } = await browser.post(resultsAddress, {
        entraObjectId: objectId
      })

      expect(response.headers.location).toBe(findAddress)
    })

    test('Should forget the earlier people when the user searches again', async () => {
      const { browser } = await searched()
      stubApi({
        [`POST ${searchPath}`]: () =>
          directoryAnswer([
            directoryUserResource({ id: otherObjectId, name: 'Someone Else' })
          ])
      })
      await browser.post(findAddress, { name: 'Someone' })

      const { response } = await browser.post(resultsAddress, {
        entraObjectId: objectId
      })

      expect(response.statusCode).toBe(statusCodes.badRequest)
    })

    test('Should forget the other people found as soon as one is chosen', async () => {
      const { browser } = await searched()
      await browser.post(resultsAddress, { entraObjectId: objectId })

      const results = await browser.get(resultsAddress)
      const another = await browser.post(resultsAddress, {
        entraObjectId: otherObjectId
      })
      const register = await browser.get(registerAddress)

      expect(results.response.headers.location).toBe(findAddress)
      expect(another.response.headers.location).toBe(findAddress)
      expect(register.response.statusCode).toBe(statusCodes.ok)
      expect(register.response.payload).toContain(personName)
      expect(register.response.payload).not.toContain(
        'distinctive.person.two@example.gov.uk'
      )
    })

    test('Should forget the people found, and the person chosen, when the page to find someone is opened', async () => {
      const found = await searched()
      const earlier = await found.browser.get(findAddress)
      const results = await found.browser.get(resultsAddress)
      const browser = await chosen()
      await browser.get(findAddress)
      const register = await browser.get(registerAddress)

      expect(earlier.response.statusCode).toBe(statusCodes.ok)
      expect(results.response.headers.location).toBe(findAddress)
      expect(register.response.headers.location).toBe(findAddress)
    })
  })

  describe('Which organisation does the person work for', () => {
    test('Should send the user back when nobody was chosen', async () => {
      const none = await createBrowser(server).get(registerAddress)
      const { browser } = await searched()
      const unchosen = await browser.get(registerAddress)

      expect(none.response.headers.location).toBe(findAddress)
      expect(unchosen.response.headers.location).toBe(resultsAddress)
    })

    test('Should ask the question with the name, with every organisation as radios', async () => {
      const browser = await chosen()

      const { response, $ } = await browser.get(registerAddress)

      expect(response.statusCode).toBe(statusCodes.ok)
      const question = `Which organisation does ${personName} work for?`
      expect($('title').text()).toContain(`${question} – Livestock Data`)
      expect(normalise($('h1').text())).toBe(question)
      const labels = $('input[name="organisation"]')
        .toArray()
        .map((input) =>
          normalise($(`label[for="${$(input).attr('id')}"]`).text())
        )
      expect(labels).toEqual(['Example Department', 'Example Agency'])
      expect($('input[name="organisation"]:checked')).toHaveLength(0)
      expect(normalise($('main button.govuk-button').text())).toBe(
        'Register person'
      )
      expect($('.govuk-back-link').attr('href')).toBe(findAddress)
    })

    test('Should carry the chosen person in a hidden field, which names who the page was made for', async () => {
      const browser = await chosen(otherObjectId)

      const { $ } = await browser.get(registerAddress)

      expect(
        $('main input[type="hidden"]')
          .toArray()
          .map((input) => [$(input).attr('name'), $(input).attr('value')])
      ).toEqual([
        ['crumb', browser.jar.crumb],
        ['entraObjectId', otherObjectId]
      ])
    })

    test('Should list every organisation, reading every page of the list', async () => {
      stubApi({
        'GET /v1/organisations': (request) => {
          const page = Number(queryOf(request).get('page[number]') ?? 1)
          const all = Array.from({ length: 120 }, (_, index) =>
            organisationResource({
              id: `00000000-0000-4000-8000-0000000005${String(index).padStart(3, '0')}`,
              name: `Example Organisation ${String(index + 1).padStart(3, '0')}`,
              parent: null
            })
          )
          return listAnswer(all.slice((page - 1) * 100, page * 100), {
            page,
            totalPages: 2,
            total: 120,
            size: 100
          })
        }
      })
      const browser = await chosen()

      const { $ } = await browser.get(registerAddress)

      expect($('input[name="organisation"]')).toHaveLength(120)
    })

    test('Should say to add an organisation first when there are none', async () => {
      stubApi({
        'GET /v1/organisations': () =>
          listAnswer([], { total: 0, totalPages: 0 })
      })
      const browser = await chosen()

      const { $ } = await browser.get(registerAddress)
      const post = await browser.post(registerAddress, {
        organisation: ids.agency
      })

      expect($('main').text()).toContain('There are no organisations yet.')
      expect($('main a[href="/admin/organisations/add"]')).toHaveLength(1)
      expect($('input[name="organisation"]')).toHaveLength(0)
      expect(post.response.statusCode).toBe(statusCodes.seeOther)
      expect(post.response.headers.location).toBe(registerAddress)
    })

    test('Should have no accessibility problems, with and without an error', async () => {
      const browser = await chosen()
      const page = await browser.get(registerAddress)
      const error = await browser.post(registerAddress, {})

      await expectNoAccessibilityViolations(page.response.payload)
      await expectNoAccessibilityViolations(error.response.payload)
    })

    test('Should register the person chosen, with the Object ID from the session and the organisation from the form', async () => {
      const browser = await chosen(otherObjectId)
      await browser.get(registerAddress)

      const { response } = await browser.post(registerAddress, {
        organisation: ids.agency
      })

      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(response.headers.location).toBe(registeredAddress)
      expect(registered).toEqual({
        data: {
          type: 'people',
          attributes: { entraObjectId: otherObjectId },
          relationships: {
            organisation: { data: { type: 'organisations', id: ids.agency } }
          }
        }
      })
      const [call] = registrations()
      expect(call.url).not.toContain(personName)
      expect(new URL(call.url).search).toBe('')
    })

    test.each([
      ['no organisation', {}],
      ['an empty answer', { organisation: '' }],
      [
        'an organisation nobody offered',
        { organisation: '00000000-0000-4000-8000-000000000999' }
      ]
    ])(
      'Should show "Select the organisation" for %s, and register nobody',
      async (_name, answers) => {
        const browser = await chosen()
        await browser.get(registerAddress)

        const { response, $ } = await browser.post(registerAddress, answers)

        expect(response.statusCode).toBe(statusCodes.badRequest)
        expect($('title').text()).toContain('Error: Which organisation does')
        expect(errorSummaryOf($)).toEqual([
          ['Select the organisation', '#organisation']
        ])
        expect(normalise($('#organisation-error').text())).toBe(
          'Error: Select the organisation'
        )
        expect(registrations()).toHaveLength(0)
      }
    )

    test.each([
      ['another person from an earlier choice', otherObjectId],
      ['someone who was never found', 'aaaaaaaa-0000-4000-8000-0000000009ff'],
      ['no person at all', null]
    ])(
      'Should register nobody, and show the register page again, when the form names %s',
      async (_name, formId) => {
        const browser = await chosen()
        await browser.get(registerAddress)

        const { response } = await browser.post(registerAddress, {
          organisation: ids.agency,
          entraObjectId: formId
        })

        expect(response.statusCode).toBe(statusCodes.seeOther)
        expect(response.headers.location).toBe(registerAddress)
        expect(registrations()).toHaveLength(0)
        expect(registered).toBeUndefined()
      }
    )

    test('Should send the Object ID from the session to the API, whatever the form held when it matched', async () => {
      const browser = await chosen(otherObjectId)
      await browser.get(registerAddress)

      await browser.post(registerAddress, { organisation: ids.agency })

      expect(registered.data.attributes.entraObjectId).toBe(otherObjectId)
    })

    test('Should refuse a person sent twice, log a security event, and register nobody', async () => {
      const browser = await chosen()
      await browser.get(registerAddress)

      const { response } = await browser.post(registerAddress, {
        organisation: ids.agency,
        entraObjectId: [objectId, objectId]
      })

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(registrations()).toHaveLength(0)
      expect(logs.text()).toContain('form-refused')
    })

    test('Should refuse a field the page does not have, log a security event, and register nobody', async () => {
      const browser = await chosen()
      await browser.get(registerAddress)

      const { response } = await browser.post(registerAddress, {
        organisation: ids.agency,
        owner: 'someone'
      })

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(registrations()).toHaveLength(0)
      expect(logs.text()).toContain('form-refused')
    })

    test('Should send the user back to choose when nobody was chosen, even with a form', async () => {
      const browser = createBrowser(server)
      await browser.get(findAddress)

      const { response } = await browser.post(registerAddress, {
        organisation: ids.agency
      })

      expect(response.headers.location).toBe(findAddress)
      expect(registrations()).toHaveLength(0)
    })

    test('Should send the user back to the people found when none was chosen yet', async () => {
      const { browser } = await searched()

      const { response } = await browser.post(registerAddress, {
        organisation: ids.agency
      })

      expect(response.headers.location).toBe(resultsAddress)
      expect(registrations()).toHaveLength(0)
    })

    test('Should show a page, not an error message, when the person is already registered, and forget them', async () => {
      stubApi({
        'POST /v1/people': () =>
          fieldErrorAnswer(
            409,
            'PERSON_ALREADY_REGISTERED',
            '/data/attributes/entraObjectId'
          )
      })
      const browser = await chosen()
      await browser.get(registerAddress)

      const { response, $ } = await browser.post(registerAddress, {
        organisation: ids.agency
      })

      expect(response.statusCode).toBe(statusCodes.conflict)
      expect($('title').text()).toContain(
        `${personName} is already registered – Livestock`
      )
      expect(normalise($('h1').text())).toBe(
        `${personName} is already registered`
      )
      expect(normalise($('main p').first().text())).toBe(
        'You do not need to register them again. They can already be chosen as a data owner, data steward, creator or reviewer.'
      )
      expect($('main a[href="/admin/people/find"]').text()).toBe(
        'Find another person'
      )
      expect($('main a[href="/admin/people"]').text()).toBe('Go to people')
      expect($('.govuk-error-summary')).toHaveLength(0)
      expect(
        (await browser.get(registerAddress)).response.headers.location
      ).toBe(findAddress)
      expect(
        (await browser.get(resultsAddress)).response.headers.location
      ).toBe(findAddress)
      await expectNoAccessibilityViolations(response.payload)
    })

    test('Should show "Select the organisation" when the API does not know the organisation', async () => {
      stubApi({
        'POST /v1/people': () =>
          fieldErrorAnswer(
            404,
            'UNKNOWN_ORGANISATION',
            '/data/relationships/organisation'
          )
      })
      const browser = await chosen()
      await browser.get(registerAddress)

      const { response, $ } = await browser.post(registerAddress, {
        organisation: ids.agency
      })

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(errorSummaryOf($)).toEqual([
        ['Select the organisation', '#organisation']
      ])
    })

    test('Should show a page, not an error message, when the person is no longer in Microsoft Entra ID, and forget them', async () => {
      stubApi({
        'POST /v1/people': () =>
          fieldErrorAnswer(
            422,
            'PERSON_NOT_IN_DIRECTORY',
            '/data/attributes/entraObjectId'
          )
      })
      const browser = await chosen()
      await browser.get(registerAddress)

      const { response, $ } = await browser.post(registerAddress, {
        organisation: ids.agency
      })

      expect(response.statusCode).toBe(statusCodes.unprocessableEntity)
      expect($('title').text()).toContain(
        'We cannot find this person in Microsoft Entra ID – Livestock'
      )
      expect(normalise($('h1').text())).toBe(
        'We cannot find this person in Microsoft Entra ID'
      )
      expect(normalise($('main p').first().text())).toBe(
        'They may have left Defra, or their account may have changed. Nobody has been registered.'
      )
      expect($('main a[href="/admin/people/find"]').text()).toBe(
        'Find a person'
      )
      expect($('.govuk-error-summary')).toHaveLength(0)
      expect(
        (await browser.get(resultsAddress)).response.headers.location
      ).toBe(findAddress)
      await expectNoAccessibilityViolations(response.payload)
    })

    test('Should show the problem page, saying nobody has been registered, when the directory is unavailable', async () => {
      stubApi({
        'POST /v1/people': () => apiError(503, 'DIRECTORY_UNAVAILABLE')
      })
      const browser = await chosen()
      await browser.get(registerAddress)

      const { response, $ } = await browser.post(registerAddress, {
        organisation: ids.agency
      })

      expect(response.statusCode).toBe(statusCodes.serviceUnavailable)
      expect(normalise($('h1').text())).toBe(problemTitle)
      expect(normalise($('main p.govuk-body').first().text())).toBe(
        directoryMessage
      )
      expect(
        (await browser.get(registeredAddress)).response.headers.location
      ).toBe('/admin/people')
      expect((await browser.get(registerAddress)).response.statusCode).toBe(
        statusCodes.ok
      )
    })

    test.each([
      [
        'the API failing',
        () => apiError(500, 'UNEXPECTED'),
        statusCodes.serviceUnavailable
      ],
      [
        'a field error the page does not have',
        () => fieldErrorAnswer(409, 'NAME_IN_USE', '/data/attributes/other'),
        statusCodes.internalServerError
      ],
      [
        'a code the UI never sends',
        () => fieldErrorAnswer(400, 'INVALID_DOCUMENT'),
        statusCodes.internalServerError
      ]
    ])('Should show the problem page for %s', async (_name, answer, status) => {
      stubApi({ 'POST /v1/people': answer })
      const browser = await chosen()
      await browser.get(registerAddress)

      const { response, $ } = await browser.post(registerAddress, {
        organisation: ids.agency
      })

      expect(response.statusCode).toBe(status)
      expect(normalise($('h1').text())).toBe(problemTitle)
      expect(normalise($('main').text())).not.toContain(directoryMessage)
    })
  })

  describe('Person registered', () => {
    async function register() {
      const browser = await chosen()
      await browser.get(registerAddress)
      await browser.post(registerAddress, { organisation: ids.agency })
      return browser
    }

    test('Should end on a confirmation page with a panel, what happens next, the contact details and a link to give feedback', async () => {
      const browser = await register()

      const { response, $ } = await browser.get(registeredAddress)

      expect(response.statusCode).toBe(statusCodes.ok)
      expect($('title').text()).toContain(
        `${personName} has been registered – Livestock Data Catalogue`
      )
      expect($('h1')).toHaveLength(1)
      expect($('h1').hasClass('govuk-panel__title')).toBe(true)
      expect(normalise($('.govuk-panel__title').text())).toBe(
        `${personName} has been registered`
      )
      expect(normalise($('main h2').text())).toBe('What happens next')
      expect(normalise($('main p.govuk-body').first().text())).toBe(
        'You can now choose them as a data owner, data steward, creator or reviewer.'
      )
      expect($('main a[href="/admin/people/find"]').text()).toBe(
        'Register another person'
      )
      expect($('main a[href="/admin/people"]').text()).toBe('Go to people')
      const email = config.get('feedbackEmail')
      const contact = $(`main a[href^="mailto:"]`)
      expect(contact.text()).toBe(email)
      expect(normalise(contact.parent().text())).toBe(
        `If you need help, contact the catalogue team at ${email}.`
      )
      expect($('main a[href="/report-a-problem"]').text()).toBe(
        'What did you think of this service?'
      )
      expect($('main form')).toHaveLength(0)
      await expectNoAccessibilityViolations(response.payload)
    })

    test('Should show it only straight after registering', async () => {
      const browser = await register()

      await browser.get(registeredAddress)
      const again = await browser.get(registeredAddress)

      expect(again.response.statusCode).toBe(statusCodes.seeOther)
      expect(again.response.headers.location).toBe('/admin/people')
    })

    test('Should not show it to someone who did not register anybody, whatever address they type', async () => {
      const { response } = await createBrowser(server).get(registeredAddress)

      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(response.headers.location).toBe('/admin/people')
    })

    test('Should forget the search, so the people found are not offered again', async () => {
      const browser = await register()

      const results = await browser.get(resultsAddress)
      const register2 = await browser.get(registerAddress)

      expect(results.response.headers.location).toBe(findAddress)
      expect(register2.response.headers.location).toBe(findAddress)
    })

    test('Should write the name as text, never as markup', async () => {
      stubApi({
        [`POST ${searchPath}`]: () =>
          directoryAnswer([
            directoryUserResource({ id: objectId, name: '<b>Bold</b>' })
          ])
      })
      const browser = await register()

      const { response } = await browser.get(registeredAddress)

      expect(response.payload).not.toContain('<b>Bold</b>')
    })
  })

  describe('Form checks', () => {
    test.each([
      ['no CSRF token', null],
      ['a wrong CSRF token', 'not-the-token']
    ])(
      'Should refuse a POST with %s on every form, and send nothing to the API',
      async (_name, crumb) => {
        const browser = await chosen()
        const calls = backendRequests().length

        for (const url of [findAddress, resultsAddress, registerAddress]) {
          const { response, $ } = await browser.post(
            url,
            {
              name: 'Distinctive',
              entraObjectId: objectId,
              organisation: ids.agency
            },
            { crumb }
          )

          expect(response.statusCode, url).toBe(statusCodes.forbidden)
          expect(normalise($('h1').text()), url).toBe(problemTitle)
        }
        expect(backendRequests()).toHaveLength(calls)
      }
    )

    test('Should refuse a name sent twice, or a field the page does not have, and send nothing to the API', async () => {
      const browser = createBrowser(server)
      await browser.get(findAddress)

      const twice = await browser.post(findAddress, { name: ['Ab', 'Cd'] })
      const extra = await browser.post(findAddress, { name: 'Ab', other: 'x' })

      expect(twice.response.statusCode).toBe(statusCodes.badRequest)
      expect(extra.response.statusCode).toBe(statusCodes.badRequest)
      expect(searchBody).toBeUndefined()
    })
  })

  describe('No name in any address or log', () => {
    test('Should put no name, email address or Object ID in an address the browser or the UI uses, or in a log, from search to outcome', async () => {
      const { browser, response: searchResponse } = await searched()
      const locations = [searchResponse.headers.location]
      const results = await browser.get(resultsAddress)
      const choose = await browser.post(resultsAddress, {
        entraObjectId: objectId
      })
      locations.push(choose.response.headers.location)
      await browser.get(registerAddress)
      const done = await browser.post(registerAddress, {
        organisation: ids.agency
      })
      locations.push(done.response.headers.location)
      await browser.get(registeredAddress)

      const addresses = [
        ...locations,
        ...backendRequests().map((request) => request.url)
      ].join(' ')
      for (const private_ of ['Distinctive', 'distinctive', objectId]) {
        expect(addresses).not.toContain(private_)
        expect(logs.text()).not.toContain(private_)
      }
      expect(results.response.statusCode).toBe(statusCodes.ok)
    })

    test('Should log no name when the directory is unavailable or the person has gone', async () => {
      stubApi({
        'POST /v1/people': () => apiError(503, 'DIRECTORY_UNAVAILABLE')
      })
      const browser = await chosen()
      await browser.post(registerAddress, { organisation: ids.agency })
      stubApi({
        'POST /v1/people': () =>
          fieldErrorAnswer(
            422,
            'PERSON_NOT_IN_DIRECTORY',
            '/data/attributes/entraObjectId'
          )
      })
      const another = await chosen()
      await another.post(registerAddress, { organisation: ids.agency })

      expect(logs.entries.length).toBeGreaterThan(0)
      expect(logs.text()).not.toContain('Distinctive')
      expect(logs.text()).not.toContain(objectId)
    })
  })
})
