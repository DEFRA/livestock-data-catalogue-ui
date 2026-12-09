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
  fieldErrorAnswer,
  ids,
  listAnswer,
  organisationResource,
  resourceAnswer
} from '#/test-helpers/records.js'

const listAddress = '/admin/organisations'
const addAddress = `${listAddress}/add`
const problemTitle = 'Sorry, there is a problem with the service'
const nameMessage = "Enter the organisation's name"
const typeMessage = 'Select the type of organisation'
const parentMessage = 'Select the parent organisation, or select None'
const websiteMessage =
  'Enter the website address in the correct format, like https://www.example.com'
const namePointer = '/data/attributes/name'
const typePointer = '/data/relationships/organisationType'
const parentPointer = '/data/relationships/parentOrganisation'
const fullPageSize = 100
const created = 201
const payloadTooLarge = 413
const maxDescription = 2000
const maxAddress = 2048

const validAnswers = {
  name: 'Example Inspectorate',
  abbreviatedName: 'EI',
  organisationType: 'EXECUTIVE_AGENCY',
  parentOrganisation: ids.department,
  websiteReference: 'https://www.example.gov.uk/inspectorate',
  description: 'A made-up inspectorate'
}

function manyOrganisations(count) {
  return Array.from({ length: count }, (_, index) =>
    organisationResource({
      id: `00000000-0000-4000-8000-0000000005${String(index).padStart(3, '0')}`,
      name: `Example Organisation ${String(index + 1).padStart(3, '0')}`,
      parent: null
    })
  )
}

describe('Add an organisation (S01, S02)', () => {
  let server
  let logs
  let sent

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
            })
          ]),
        'POST /v1/organisations': async (request) => {
          sent = await request.json()
          return resourceAnswer(
            organisationResource({ name: sent.data.attributes.name }),
            1,
            created
          )
        },
        ...overrides
      })
    )
  }

  beforeEach(() => {
    sent = undefined
    logs.clear()
    clearReferenceDataCache()
    stubApi()
  })

  function postsToOrganisations() {
    return backendRequests().filter(
      (request) =>
        request.method === 'POST' &&
        new URL(request.url).pathname === '/v1/organisations'
    )
  }

  function add(fields, options) {
    return createBrowser(server).submit(addAddress, addAddress, fields, options)
  }

  function errorSummaryOf($) {
    return $('.govuk-error-summary__list a')
      .toArray()
      .map((link) => [normalise($(link).text()), $(link).attr('href')])
  }

  describe('The page', () => {
    test('Should ask every question, with the labels and hints in the plan', async () => {
      const { response, $ } = await createBrowser(server).get(addAddress)

      expect(response.statusCode).toBe(statusCodes.ok)
      expect($('title').text()).toContain(
        'Add an organisation – Livestock Data Catalogue'
      )
      expect(normalise($('h1').text())).toBe('Add an organisation')
      expect(normalise($('label[for="name"]').text())).toBe('Name')
      expect(normalise($('label[for="abbreviatedName"]').text())).toBe(
        'Abbreviated name (optional)'
      )
      expect(
        normalise($('fieldset:has(#organisationType) legend').text())
      ).toBe('Type')
      expect(
        normalise($('fieldset:has(#parentOrganisation) legend').text())
      ).toBe('Parent organisation')
      expect(normalise($('label[for="websiteReference"]').text())).toBe(
        'Website (optional)'
      )
      expect(normalise($('label[for="description"]').text())).toBe(
        'Description (optional)'
      )
      expect($('#websiteReference').attr('spellcheck')).toBe('false')
      expect($('#abbreviatedName').attr('spellcheck')).toBe('false')
      expect($('#description').attr('spellcheck')).toBeUndefined()
      expect($('#name').attr('spellcheck')).toBeUndefined()
      expect(normalise($('#description-hint').text())).toBe(
        'Do not include personal data or anything above OFFICIAL'
      )
      expect(
        $('#description')
          .closest('.govuk-character-count')
          .attr('data-maxlength')
      ).toBe('2000')
      expect(normalise($('main button.govuk-button').text())).toBe(
        'Save organisation'
      )
    })

    test('Should be a POST form with the CSRF token, that checks nothing in the browser', async () => {
      const browser = createBrowser(server)
      const { $ } = await browser.get(addAddress)
      const form = $('main form')

      expect(form.attr('method')).toBe('post')
      expect(form.attr('novalidate')).toBeDefined()
      expect(form.find('input[name="crumb"]').attr('value')).toBe(
        browser.jar.crumb
      )
      expect($('[required]')).toHaveLength(0)
    })

    test('Should offer each organisation type by name', async () => {
      const { $ } = await createBrowser(server).get(addAddress)

      const labels = $('input[name="organisationType"]')
        .toArray()
        .map((input) =>
          normalise($(`label[for="${$(input).attr('id')}"]`).text())
        )
      expect(labels).toEqual(['Government Department', 'Executive Agency'])
    })

    test('Should offer every organisation as the parent, then "or" and "None", with none chosen', async () => {
      stubApi({
        'GET /v1/organisations': (request) => {
          const query = queryOf(request)
          const page = Number(query.get('page[number]') ?? 1)
          const all = manyOrganisations(120)
          return listAnswer(
            all.slice((page - 1) * fullPageSize, page * fullPageSize),
            { page, totalPages: 2, total: 120, size: fullPageSize }
          )
        }
      })
      const { $ } = await createBrowser(server).get(addAddress)

      const parents = $('input[name="parentOrganisation"]')
      expect(parents).toHaveLength(121)
      expect(parents.last().attr('value')).toBe('none')
      expect(
        normalise($(`label[for="${parents.last().attr('id')}"]`).text())
      ).toBe('None')
      expect(
        $('fieldset:has(#parentOrganisation) .govuk-radios__divider')
          .text()
          .trim()
      ).toBe('or')
      expect($('input[name="parentOrganisation"]:checked')).toHaveLength(0)
      expect($('input[name="organisationType"]:checked')).toHaveLength(0)
    })

    test('Should have a back link to the list', async () => {
      const { $ } = await createBrowser(server).get(addAddress)

      expect($('.govuk-back-link').attr('href')).toBe(listAddress)
    })

    test('Should have no accessibility problems', async () => {
      const { response } = await createBrowser(server).get(addAddress)

      await expectNoAccessibilityViolations(response.payload)
    })

    test('Should show the problem page when the API fails', async () => {
      stubApi({ 'GET /v1/organisations': () => apiError(500, 'UNEXPECTED') })
      const { response, $ } = await createBrowser(server).get(addAddress)

      expect(response.statusCode).toBe(statusCodes.serviceUnavailable)
      expect(normalise($('h1').text())).toBe(problemTitle)
    })
  })

  describe('Create an Organisation', () => {
    test('Should save the organisation with its name, abbreviated name, type, parent, website and description, and show it in the list', async () => {
      const browser = createBrowser(server)
      await browser.get(addAddress)

      const { response } = await browser.post(addAddress, validAnswers)

      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(response.headers.location).toBe(listAddress)
      expect(sent).toEqual({
        data: {
          type: 'organisations',
          attributes: {
            name: 'Example Inspectorate',
            abbreviatedName: 'EI',
            websiteReference: 'https://www.example.gov.uk/inspectorate',
            description: 'A made-up inspectorate'
          },
          relationships: {
            organisationType: {
              data: { type: 'organisationTypes', id: 'EXECUTIVE_AGENCY' }
            },
            parentOrganisation: {
              data: { type: 'organisations', id: ids.department }
            }
          }
        }
      })
      const [post] = postsToOrganisations()
      expect(post.headers.get('authorization')).toBe('Bearer fake-access-token')
      expect(post.headers.get('if-match')).toBeNull()
    })

    test('Should show a success message on the list, once, before the heading', async () => {
      const browser = createBrowser(server)
      await browser.get(addAddress)
      await browser.post(addAddress, validAnswers)

      const first = await browser.get(listAddress)
      const second = await browser.get(listAddress)

      const banner = first.$('.govuk-notification-banner--success')
      expect(
        normalise(banner.find('.govuk-notification-banner__title').text())
      ).toBe('Success')
      expect(
        normalise(banner.find('.govuk-notification-banner__heading').text())
      ).toBe('Organisation added. Its name is Example Inspectorate')
      expect(
        banner.nextAll('h1').length + banner.next('h1').length
      ).toBeGreaterThan(0)
      expect(second.$('.govuk-notification-banner')).toHaveLength(0)
    })

    test('Should not show the success message on a page the user opens without saving', async () => {
      const { $ } = await createBrowser(server).get(listAddress)

      expect($('.govuk-notification-banner')).toHaveLength(0)
    })

    test('Should leave out an optional answer left blank, and trim every answer', async () => {
      const { response } = await add({
        ...validAnswers,
        name: '  Example Inspectorate  ',
        abbreviatedName: '   ',
        websiteReference: '',
        description: ''
      })

      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(sent.data.attributes).toEqual({ name: 'Example Inspectorate' })
    })

    test('Should send no parent when "None" is chosen', async () => {
      await add({ ...validAnswers, parentOrganisation: 'none' })

      expect(sent.data.relationships).toEqual({
        organisationType: {
          data: { type: 'organisationTypes', id: 'EXECUTIVE_AGENCY' }
        }
      })
    })

    test.each([
      ['an https address', 'https://www.example.gov.uk/inspectorate'],
      ['an http address', 'http://www.example.gov.uk/inspectorate'],
      ['an address with a port', 'https://www.example.gov.uk:8443/a?b=c#d']
    ])('Should accept %s as the website', async (_name, address) => {
      const { response } = await add({
        ...validAnswers,
        websiteReference: address
      })

      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(sent.data.attributes.websiteReference).toBe(address)
    })

    test('Should count a line break as one character, as the API does, and send it as \\n', async () => {
      // A browser sends each line break as \r\n: 399 lines of "line" and then
      // "lines" are 2,394 + 5 characters as sent and 2,000 as the API counts them
      const description = `${'line\r\n'.repeat(399)}lines`

      const { response } = await add({ ...validAnswers, description })

      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(sent.data.attributes.description).toBe(
        `${'line\n'.repeat(399)}lines`
      )
      expect(sent.data.attributes.description).toHaveLength(maxDescription)
    })

    test('Should refuse a description of 2,001 characters with line breaks, counted as the API does', async () => {
      const description = `${'line\r\n'.repeat(399)}lines!`

      const { response, $ } = await add({ ...validAnswers, description })

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(errorSummaryOf($)).toEqual([
        ['Description must be 2,000 characters or fewer', '#description']
      ])
    })

    test('Should accept answers of exactly the longest length', async () => {
      const { response } = await add({
        ...validAnswers,
        name: 'n'.repeat(200),
        abbreviatedName: 'a'.repeat(200),
        description: 'd'.repeat(maxDescription),
        websiteReference: `https://www.example.gov.uk/${'a'.repeat(maxAddress - 'https://www.example.gov.uk/'.length)}`
      })

      expect(response.statusCode).toBe(statusCodes.seeOther)
    })

    test('Should forget the cached organisation names, so the new organisation shows at once', async () => {
      const browser = createBrowser(server)
      await browser.get(listAddress)
      const namesBefore = backendRequests().filter(
        (request) => queryOf(request).get('page[size]') === '100'
      ).length

      await browser.get(listAddress)
      const namesCached = backendRequests().filter(
        (request) => queryOf(request).get('page[size]') === '100'
      ).length
      await browser.get(addAddress)
      await browser.post(addAddress, validAnswers)
      await browser.get(listAddress)
      const namesAfterSave = backendRequests().filter(
        (request) => queryOf(request).get('page[size]') === '100'
      ).length

      // The second list used the names kept; the list after the save read them again
      expect(namesCached).toBe(namesBefore)
      expect(namesAfterSave).toBeGreaterThan(namesCached)
    })
  })

  describe('Problems with the answers', () => {
    test.each([
      ['no name', { name: '' }, nameMessage, '#name'],
      ['a name of only spaces', { name: '   ' }, nameMessage, '#name'],
      [
        'a name over 200 characters',
        { name: 'n'.repeat(201) },
        'Name must be 200 characters or fewer',
        '#name'
      ],
      [
        'an abbreviated name over 200 characters',
        { abbreviatedName: 'a'.repeat(201) },
        'Abbreviated name must be 200 characters or fewer',
        '#abbreviatedName'
      ],
      [
        'no type',
        { organisationType: undefined },
        typeMessage,
        '#organisationType'
      ],
      [
        'a type nobody offered',
        { organisationType: 'CHARITY' },
        typeMessage,
        '#organisationType'
      ],
      [
        'no parent',
        { parentOrganisation: undefined },
        parentMessage,
        '#parentOrganisation'
      ],
      [
        'a parent nobody offered',
        { parentOrganisation: '00000000-0000-4000-8000-000000000999' },
        parentMessage,
        '#parentOrganisation'
      ],
      [
        'a website with no scheme',
        { websiteReference: 'www.example.gov.uk' },
        websiteMessage,
        '#websiteReference'
      ],
      [
        'a website that is not http or https',
        { websiteReference: 'ftp://www.example.gov.uk' },
        websiteMessage,
        '#websiteReference'
      ],
      [
        'a website that is a script',
        { websiteReference: 'javascript:alert(1)' },
        websiteMessage,
        '#websiteReference'
      ],
      [
        'a website with a space',
        { websiteReference: 'https://www.example .gov.uk' },
        websiteMessage,
        '#websiteReference'
      ],
      [
        'a website with a user name',
        { websiteReference: 'https://user@www.example.gov.uk' },
        websiteMessage,
        '#websiteReference'
      ],
      [
        'a website over 2,048 characters',
        {
          websiteReference: `https://www.example.gov.uk/${'a'.repeat(maxAddress)}`
        },
        'Website address must be 2,048 characters or fewer',
        '#websiteReference'
      ],
      [
        'a description over 2,000 characters',
        { description: 'd'.repeat(maxDescription + 1) },
        'Description must be 2,000 characters or fewer',
        '#description'
      ]
    ])(
      'Should show the GOV.UK error pattern for %s',
      async (_name, change, message, anchor) => {
        const answers = { ...validAnswers, ...change }
        Object.keys(answers).forEach(
          (key) => answers[key] === undefined && delete answers[key]
        )

        const { response, $ } = await add(answers)

        expect(response.statusCode).toBe(statusCodes.badRequest)
        expect($('title').text()).toContain(
          'Error: Add an organisation – Livestock Data Catalogue'
        )
        expect(normalise($('.govuk-error-summary__title').text())).toBe(
          'There is a problem'
        )
        expect(errorSummaryOf($)).toEqual([[message, anchor]])
        expect(
          normalise($(`${anchor}-error`).text()).replace(/^Error: /, '')
        ).toBe(message)
        expect($(`${anchor}-error`).find('.govuk-visually-hidden').text()).toBe(
          'Error:'
        )
        expect(postsToOrganisations()).toHaveLength(0)
      }
    )

    test('Should list every problem at once, in the order of the page, and keep the answers', async () => {
      const { response, $ } = await add({
        name: '',
        abbreviatedName: 'EI',
        parentOrganisation: ids.department,
        websiteReference: 'nonsense',
        description: 'Keep this description'
      })

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(errorSummaryOf($)).toEqual([
        [nameMessage, '#name'],
        [typeMessage, '#organisationType'],
        [websiteMessage, '#websiteReference']
      ])
      expect($('#name').val()).toBe('')
      expect($('#abbreviatedName').val()).toBe('EI')
      expect($('#websiteReference').val()).toBe('nonsense')
      expect($('#description').text().trim()).toBe('Keep this description')
      expect(
        $(`input[name="parentOrganisation"][value="${ids.department}"]`).attr(
          'checked'
        )
      ).toBeDefined()
    })

    test('Should keep the chosen type and "None" when another answer is wrong', async () => {
      const { $ } = await add({
        ...validAnswers,
        name: '',
        parentOrganisation: 'none'
      })

      expect(
        $('input[name="organisationType"][value="EXECUTIVE_AGENCY"]').attr(
          'checked'
        )
      ).toBeDefined()
      expect(
        $('input[name="parentOrganisation"][value="none"]').attr('checked')
      ).toBeDefined()
    })

    test('Should write the answers back as text, never as markup', async () => {
      const { response } = await add({
        ...validAnswers,
        name: '',
        abbreviatedName: '"><script>alert(1)</script>'
      })

      expect(response.payload).not.toContain('<script>alert(1)')
    })

    test('Should have no accessibility problems with errors', async () => {
      const { response } = await add({ name: '', websiteReference: 'nonsense' })

      await expectNoAccessibilityViolations(response.payload)
    })
  })

  describe('Problems the API finds', () => {
    test.each([
      [
        'NAME_IN_USE',
        409,
        namePointer,
        'An organisation with this name already exists',
        '#name'
      ],
      ['REQUIRED', 400, namePointer, nameMessage, '#name'],
      [
        'TOO_LONG',
        400,
        namePointer,
        'Name must be 200 characters or fewer',
        '#name'
      ],
      [
        'UNKNOWN_PARENT_ORGANISATION',
        404,
        parentPointer,
        parentMessage,
        '#parentOrganisation'
      ],
      ['UNKNOWN_CODE', 404, typePointer, typeMessage, '#organisationType'],
      [
        'REQUIRED',
        400,
        `${typePointer}/data`,
        typeMessage,
        '#organisationType'
      ],
      [
        'INVALID_URI',
        400,
        '/data/attributes/websiteReference',
        websiteMessage,
        '#websiteReference'
      ]
    ])(
      'Should show %s as a message on the field',
      async (code, status, pointer, message, anchor) => {
        stubApi({
          'POST /v1/organisations': () =>
            fieldErrorAnswer(status, code, pointer)
        })

        const { response, $ } = await add(validAnswers)

        expect(response.statusCode).toBe(statusCodes.badRequest)
        expect(errorSummaryOf($)).toEqual([[message, anchor]])
        expect($('#name').val()).toBe('Example Inspectorate')
        expect($('.govuk-notification-banner')).toHaveLength(0)
      }
    )

    test('Should have no accessibility problems with an error from the API', async () => {
      stubApi({
        'POST /v1/organisations': () =>
          fieldErrorAnswer(409, 'NAME_IN_USE', namePointer)
      })
      const { response } = await add(validAnswers)

      await expectNoAccessibilityViolations(response.payload)
    })

    test.each([
      [
        'a code the UI never sends',
        () => fieldErrorAnswer(400, 'INVALID_DOCUMENT'),
        statusCodes.internalServerError
      ],
      [
        'a field code for a member the page does not have',
        () => fieldErrorAnswer(409, 'NAME_IN_USE', '/data/attributes/other'),
        statusCodes.internalServerError
      ],
      [
        'the API failing',
        () => apiError(500, 'UNEXPECTED'),
        statusCodes.serviceUnavailable
      ],
      [
        'too many requests',
        () => apiError(429, 'TOO_MANY_REQUESTS'),
        statusCodes.tooManyRequests
      ]
    ])('Should show the problem page for %s', async (_name, answer, status) => {
      stubApi({ 'POST /v1/organisations': answer })

      const { response, $ } = await add(validAnswers)

      expect(response.statusCode).toBe(status)
      expect(normalise($('h1').text())).toBe(problemTitle)
    })

    test('Should show "Page not found" when the API refuses the user', async () => {
      stubApi({ 'POST /v1/organisations': () => apiError(403, 'FORBIDDEN') })

      const { response, $ } = await add(validAnswers)

      expect(response.statusCode).toBe(statusCodes.notFound)
      expect(normalise($('h1').text())).toBe('Page not found')
    })
  })

  describe('Form checks', () => {
    test.each([
      ['no CSRF token', null],
      ['a wrong CSRF token', 'not-the-token']
    ])(
      'Should refuse a POST with %s, and send nothing to the API',
      async (_name, crumb) => {
        const browser = createBrowser(server)
        await browser.get(addAddress)

        const { response, $ } = await browser.post(addAddress, validAnswers, {
          crumb
        })

        expect(response.statusCode).toBe(statusCodes.forbidden)
        expect(normalise($('h1').text())).toBe(problemTitle)
        expect(postsToOrganisations()).toHaveLength(0)
      }
    )

    test('Should refuse a field the page does not have, log a security event, and send nothing to the API', async () => {
      const { response, $ } = await add({ ...validAnswers, owner: 'someone' })

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(normalise($('h1').text())).toBe(problemTitle)
      expect(postsToOrganisations()).toHaveLength(0)
      expect(logs.text()).toContain('form-refused')
      expect(logs.text()).not.toContain('someone')
    })

    test('Should refuse a field that is sent twice', async () => {
      const { response } = await add({ ...validAnswers, name: ['A', 'B'] })

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(postsToOrganisations()).toHaveLength(0)
    })

    test('Should refuse a form that is not form data', async () => {
      const browser = createBrowser(server)
      const { jar } = browser
      await browser.get(addAddress)

      const response = await server.inject({
        method: 'POST',
        url: addAddress,
        auth: {
          strategy: 'session',
          credentials: {
            id: '11111111-1111-1111-1111-111111111111',
            accessToken: 'fake-access-token'
          }
        },
        headers: {
          'content-type': 'application/json',
          cookie: `crumb=${jar.crumb}; session=${jar.session}`
        },
        payload: JSON.stringify({ crumb: jar.crumb, ...validAnswers })
      })

      expect(response.statusCode).toBe(statusCodes.unsupportedMediaType)
      expect(postsToOrganisations()).toHaveLength(0)
    })

    test('Should refuse a form that is too large', async () => {
      const { response } = await add({
        ...validAnswers,
        description: 'd'.repeat(20000)
      })

      expect(response.statusCode).toBe(payloadTooLarge)
      expect(postsToOrganisations()).toHaveLength(0)
    })
  })

  describe('What is logged', () => {
    test('Should log no answer when a form is saved, refused or fails', async () => {
      const secret = 'Distinctive Organisation Name'
      await add({ ...validAnswers, name: secret })
      await add({ ...validAnswers, name: secret, owner: 'x' })
      stubApi({ 'POST /v1/organisations': () => apiError(500, 'UNEXPECTED') })
      await add({ ...validAnswers, name: secret })

      expect(logs.entries.length).toBeGreaterThan(0)
      expect(logs.text()).not.toContain(secret)
    })
  })
})
