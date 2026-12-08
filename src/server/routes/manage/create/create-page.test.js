import { statusCodes } from '#/server/common/constants/status-codes.js'
import { clearReferenceDataCache } from '#/server/common/helpers/catalogue-api/reference-data.js'
import { createServer } from '#/server/server.js'
import { captureLogs, normalise } from '#/test-helpers/admin.js'
import { expectNoAccessibilityViolations } from '#/test-helpers/axe.js'
import { createBrowser } from '#/test-helpers/browser.js'
import { backendRequests, stubBackend } from '#/test-helpers/catalogue-api.js'
import { apiError, queryOf } from '#/test-helpers/catalogue-stubs.js'
import { dataAssetDocument } from '#/test-helpers/data-asset-fixtures.js'
import { createController } from './create-controller.js'
import { manageHandlers } from '#/test-helpers/manage.js'
import {
  fieldErrorAnswer,
  ids,
  listAnswer,
  organisationResource
} from '#/test-helpers/records.js'

const createAddress = '/manage/data-assets/create'
const listAddress = '/manage/data-assets'
const serviceName = 'Livestock Data Catalogue'
const notFoundTitle = 'Page not found'
const problemTitle = 'Sorry, there is a problem with the service'
const titlePointer = '/data/attributes/titleName'
const organisationPointer = '/data/relationships/organisation'
const fullPageSize = 100
const created = 201
const organisationMessage = 'Select the organisation that owns the data asset'
const jsonApiMediaType = 'application/vnd.api+json'

const validAnswers = {
  titleName: 'Example Animal Movements',
  description: 'Example movements of animals between holdings',
  organisation: ids.agency
}

function organisations(count) {
  return Array.from({ length: count }, (_, index) =>
    organisationResource({
      id:
        index === 0
          ? ids.agency
          : `00000000-0000-4000-8000-0000000005${String(index).padStart(3, '0')}`,
      name: `Example Organisation ${String(index + 1).padStart(3, '0')}`,
      parent: null
    })
  )
}

/** The API's answer to a create: the new draft, with its revision. */
function createdAnswer(identifier = 'DA11115') {
  const body = dataAssetDocument({ canManage: true, state: 'DRAFT' })
  body.data.id = identifier
  return [
    JSON.stringify(body),
    {
      status: created,
      headers: { 'content-type': jsonApiMediaType, etag: '"1"' }
    }
  ]
}

describe('Create a data asset (UI-PAGES.md section 5.2, S05)', () => {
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

  function stubApi({ overrides = {}, ...user } = {}) {
    stubBackend(
      manageHandlers(
        {
          'GET /v1/organisations': () => listAnswer(organisations(3)),
          'POST /v1/data-assets': async (request) => {
            sent = await request.json()
            return createdAnswer()
          },
          ...overrides
        },
        user
      )
    )
  }

  beforeEach(() => {
    sent = undefined
    logs.clear()
    clearReferenceDataCache()
  })

  function posts() {
    return backendRequests().filter(
      (request) =>
        request.method === 'POST' &&
        new URL(request.url).pathname === '/v1/data-assets'
    )
  }

  function callsExceptMe() {
    return backendRequests().filter(
      (request) => new URL(request.url).pathname !== '/v1/me'
    )
  }

  function create(fields, { auth } = {}) {
    const browser =
      auth === undefined ? createBrowser(server) : createBrowser(server, auth)
    return browser.submit(createAddress, createAddress, fields)
  }

  function errorSummaryOf($) {
    return $('.govuk-error-summary__list a')
      .toArray()
      .map((link) => [normalise($(link).text()), $(link).attr('href')])
  }

  describe('The page', () => {
    test('Should ask the 3 related questions, with the labels and hints in the plan', async () => {
      stubApi()

      const { response, $ } = await createBrowser(server).get(createAddress)

      expect(response.statusCode).toBe(statusCodes.ok)
      expect($('title').text()).toContain(
        `What is the data asset? – ${serviceName}`
      )
      expect(normalise($('.govuk-caption-l').text())).toBe(
        'Create a data asset'
      )
      expect(normalise($('h1').text())).toBe('What is the data asset?')
      expect(normalise($('label[for="titleName"]').text())).toBe('Title')
      expect($('#titleName').hasClass('govuk-!-width-full')).toBe(true)
      expect(normalise($('#titleName-hint').text())).toBe(
        'Use a name people will recognise, for example Animal Movement'
      )
      expect(normalise($('label[for="description"]').text())).toBe(
        'Description'
      )
      expect(
        $('#description')
          .closest('.govuk-character-count')
          .attr('data-maxlength')
      ).toBe('2000')
      expect(normalise($('#description-hint').text())).toBe(
        'Say what data it contains, why it exists and how it can be used – do not include personal data or anything above OFFICIAL'
      )
      expect(
        normalise($('fieldset:has(input[name="organisation"]) legend').text())
      ).toBe('Which organisation owns it?')
      expect(normalise($('#organisation-hint').text())).toBe(
        'You cannot change this after you create the data asset'
      )
      expect(normalise($('main form button').text())).toBe('Create data asset')
    })

    test('Should be a form that posts to itself, with no browser checks and the CSRF token', async () => {
      stubApi()

      const { $ } = await createBrowser(server).get(createAddress)

      const form = $('main form')
      expect(form.attr('method')).toBe('post')
      expect(form.attr('action')).toBe(createAddress)
      expect(form.attr('novalidate')).toBeDefined()
      expect($('input[name="crumb"]').attr('value')).toBeTruthy()
    })

    test('Should have a back link to Your data assets', async () => {
      stubApi()

      const { $ } = await createBrowser(server).get(createAddress)

      expect($('.govuk-back-link').attr('href')).toBe(listAddress)
      expect(normalise($('.govuk-back-link').text())).toBe('Your data assets')
    })

    test('Should list every organisation as a radio, however many there are (UD24)', async () => {
      stubApi({
        overrides: {
          'GET /v1/organisations': (request) => {
            const page = Number(queryOf(request).get('page[number]') ?? 1)
            const all = organisations(230)
            return listAnswer(
              all.slice((page - 1) * fullPageSize, page * fullPageSize),
              { page, totalPages: 3, total: 230, size: fullPageSize }
            )
          }
        }
      })

      const { $ } = await createBrowser(server).get(createAddress)

      const radios = $('input[name="organisation"]')
      expect(radios).toHaveLength(230)
      expect($('input[name="organisation"]:checked')).toHaveLength(0)
      expect(
        normalise($(`label[for="${radios.last().attr('id')}"]`).text())
      ).toBe('Example Organisation 230')
      const requests = backendRequests().filter(
        (request) => new URL(request.url).pathname === '/v1/organisations'
      )
      expect(requests.length).toBeGreaterThanOrEqual(3)
      expect(queryOf(requests[0]).get('page[size]')).toBe('100')
    })

    test('Should show an organisation by its name and keep its ID as the value', async () => {
      stubApi()

      const { $ } = await createBrowser(server).get(createAddress)

      const first = $('input[name="organisation"]').first()
      expect(first.attr('value')).toBe(ids.agency)
      expect(normalise($(`label[for="${first.attr('id')}"]`).text())).toBe(
        'Example Organisation 001'
      )
    })
  })

  describe('Who can see it', () => {
    test.each([
      ['a data steward', ['DataSteward']],
      ['someone with both roles', ['DataSteward', 'Administrator']]
    ])('Should show the page to %s', async (_who, roles) => {
      stubApi({ roles })

      const { response } = await createBrowser(server).get(createAddress)

      expect(response.statusCode).toBe(statusCodes.ok)
    })

    test.each([
      ['an administrator without the DataSteward role', ['Administrator']],
      ['a catalogue user', ['CatalogueUser']]
    ])(
      'Should show "Page not found" to %s, for GET and POST, and call nothing else',
      async (_who, roles) => {
        stubApi({ roles })
        const browser = createBrowser(server)

        const get = await browser.get(createAddress)
        const post = await browser.post(createAddress, validAnswers)

        expect(get.response.statusCode).toBe(statusCodes.notFound)
        expect(normalise(get.$('h1').text())).toBe(notFoundTitle)
        expect(post.response.statusCode).toBe(statusCodes.notFound)
        expect(posts()).toHaveLength(0)
        expect(callsExceptMe()).toHaveLength(0)
      }
    )

    test('Should show an administrator without the role no create button on Your data assets, and "Page not found" here (Q39)', async () => {
      stubApi({ roles: ['Administrator'] })
      const browser = createBrowser(server)

      const list = await browser.get(listAddress)
      const page = await browser.get(createAddress)

      expect(list.$('main a.govuk-button')).toHaveLength(0)
      expect(page.response.statusCode).toBe(statusCodes.notFound)
    })

    test('Should send someone who is not signed in to sign in', async () => {
      stubApi()

      const { response } = await createBrowser(server, null).get(createAddress)

      expect([statusCodes.found, statusCodes.seeOther]).toContain(
        response.statusCode
      )
      expect(response.headers.location).toContain('/auth/sign-in')
    })

    test('Should show a data steward who is not a registered person "You cannot create a data asset yet", with no call to the API (REG-AC-036)', async () => {
      stubApi({ personId: null })

      const { response, $ } = await createBrowser(server).get(createAddress)

      expect(response.statusCode).toBe(statusCodes.forbidden)
      expect($('title').text()).toContain(
        `You cannot create a data asset yet – ${serviceName}`
      )
      expect(normalise($('h1').text())).toBe(
        'You cannot create a data asset yet'
      )
      expect(normalise($('main p.govuk-body').first().text())).toBe(
        'You need to be registered in the catalogue before you can create a data asset. Ask a catalogue administrator to register you.'
      )
      const link = $('main a.govuk-link')
      expect(normalise(link.text())).toBe('Go to your data assets')
      expect(link.attr('href')).toBe(listAddress)
      expect($('.govuk-error-summary')).toHaveLength(0)
      expect(callsExceptMe()).toHaveLength(0)
    })

    test('Should create nothing for a data steward who is not a registered person who posts anyway', async () => {
      stubApi({ personId: null })

      const { response, $ } = await create(validAnswers)

      expect(response.statusCode).toBe(statusCodes.forbidden)
      expect(normalise($('h1').text())).toBe(
        'You cannot create a data asset yet'
      )
      expect(posts()).toHaveLength(0)
    })

    test('Should still show a data steward who is not registered the list of their data assets', async () => {
      stubApi({ personId: null })

      const { response } = await createBrowser(server).get(listAddress)

      expect(response.statusCode).toBe(statusCodes.ok)
    })
  })

  describe('Creating a data asset (criterion 4)', () => {
    test('Should send the title, the description and the organisation, and nothing else, to the API', async () => {
      stubApi()

      const { response } = await create(validAnswers)

      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(sent).toEqual({
        data: {
          type: 'dataAssets',
          attributes: {
            titleName: 'Example Animal Movements',
            description: 'Example movements of animals between holdings'
          },
          relationships: {
            organisation: { data: { type: 'organisations', id: ids.agency } }
          }
        }
      })
    })

    test("Should send the user to the new data asset's overview, by the identifier the API gave", async () => {
      stubApi()

      const { response } = await create(validAnswers)

      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(response.headers.location).toBe('/manage/data-assets/DA11115')
    })

    test("Should trim the answers, and send a browser's line breaks as the API counts them", async () => {
      stubApi()

      await create({
        ...validAnswers,
        titleName: '  Example Animal Movements  ',
        description: 'One\r\nTwo'
      })

      expect(sent.data.attributes.titleName).toBe('Example Animal Movements')
      expect(sent.data.attributes.description).toBe('One\nTwo')
    })

    test('Should accept a title of 200 characters and a description of 2,000', async () => {
      stubApi()

      const { response } = await create({
        ...validAnswers,
        titleName: 'a'.repeat(200),
        description: 'b'.repeat(2000)
      })

      expect(response.statusCode).toBe(statusCodes.seeOther)
    })

    test('Should keep the success message out of the address', async () => {
      stubApi()

      const { response } = await create(validAnswers)

      expect(response.headers.location).not.toContain('created')
      expect(response.headers.location).not.toContain('?')
    })
  })

  describe('Answers that are left out or wrong (criterion 5, REG-AC-032 to REG-AC-035)', () => {
    test('Should show the 3 errors in order when nothing is entered, with the summary linking to each field, and send nothing', async () => {
      stubApi()

      const { response, $ } = await create({
        titleName: '',
        description: '',
        organisation: ''
      })

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect($('title').text()).toContain(
        `Error: What is the data asset? – ${serviceName}`
      )
      expect(normalise($('.govuk-error-summary__title').text())).toBe(
        'There is a problem'
      )
      expect(errorSummaryOf($)).toEqual([
        ['Enter a title', '#titleName'],
        ['Enter a description', '#description'],
        [organisationMessage, '#organisation']
      ])
      expect(normalise($('#titleName-error').text())).toBe(
        'Error: Enter a title'
      )
      expect(normalise($('#description-error').text())).toBe(
        'Error: Enter a description'
      )
      expect(normalise($('#organisation-error').text())).toBe(
        `Error: ${organisationMessage}`
      )
      expect(posts()).toHaveLength(0)
    })

    test('Should say a title of only spaces is missing', async () => {
      stubApi()

      const { $ } = await create({ ...validAnswers, titleName: '   ' })

      expect(errorSummaryOf($)).toEqual([['Enter a title', '#titleName']])
    })

    test('Should refuse a title of 201 characters, and keep the answers the user typed', async () => {
      stubApi()
      const long = 'a'.repeat(201)

      const { response, $ } = await create({ ...validAnswers, titleName: long })

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(errorSummaryOf($)).toEqual([
        ['Title must be 200 characters or fewer', '#titleName']
      ])
      expect($('#titleName').attr('value')).toBe(long)
      expect($('#description').text()).toContain(validAnswers.description)
      expect($('input[name="organisation"]:checked').attr('value')).toBe(
        ids.agency
      )
      expect(posts()).toHaveLength(0)
    })

    test('Should refuse a description of 2,001 characters', async () => {
      stubApi()

      const { $ } = await create({
        ...validAnswers,
        description: 'b'.repeat(2001)
      })

      expect(errorSummaryOf($)).toEqual([
        ['Description must be 2,000 characters or fewer', '#description']
      ])
    })

    test.each([
      [
        'an organisation that is not one of the options',
        'ffffffff-0000-4000-8000-000000000999'
      ],
      ['text that is not an ID', 'not-an-id'],
      ['no organisation', '']
    ])(
      'Should refuse %s with "Select the organisation that owns the data asset", and send nothing (REG-AC-035)',
      async (_name, organisation) => {
        stubApi()

        const { response, $ } = await create({ ...validAnswers, organisation })

        expect(response.statusCode).toBe(statusCodes.badRequest)
        expect(errorSummaryOf($)).toEqual([
          [organisationMessage, '#organisation']
        ])
        expect(posts()).toHaveLength(0)
      }
    )

    test('Should escape what the user typed when it shows it again', async () => {
      stubApi()

      const { $ } = await create({
        ...validAnswers,
        titleName: '<script>alert(1)</script>',
        description: ''
      })

      expect($('main script')).toHaveLength(0)
      expect($('#titleName').attr('value')).toBe('<script>alert(1)</script>')
    })
  })

  describe('What the API says about the answers', () => {
    test('Should show "A data asset with this title already exists" on the title, and keep the answers (TITLE_NAME_IN_USE, REG-AC-033)', async () => {
      stubApi({
        overrides: {
          'POST /v1/data-assets': () =>
            fieldErrorAnswer(
              statusCodes.conflict,
              'TITLE_NAME_IN_USE',
              titlePointer
            )
        }
      })

      const { response, $ } = await create(validAnswers)

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(errorSummaryOf($)).toEqual([
        ['A data asset with this title already exists', '#titleName']
      ])
      expect(normalise($('#titleName-error').text())).toBe(
        'Error: A data asset with this title already exists'
      )
      expect($('#titleName').attr('value')).toBe(validAnswers.titleName)
    })

    test.each([
      [
        'REQUIRED',
        statusCodes.badRequest,
        titlePointer,
        'Enter a title',
        '#titleName'
      ],
      [
        'TOO_LONG',
        statusCodes.badRequest,
        titlePointer,
        'Title must be 200 characters or fewer',
        '#titleName'
      ],
      [
        'REQUIRED',
        statusCodes.badRequest,
        '/data/attributes/description',
        'Enter a description',
        '#description'
      ],
      [
        'TOO_LONG',
        statusCodes.badRequest,
        '/data/attributes/description',
        'Description must be 2,000 characters or fewer',
        '#description'
      ],
      [
        'UNKNOWN_ORGANISATION',
        statusCodes.notFound,
        organisationPointer,
        organisationMessage,
        '#organisation'
      ],
      [
        'REQUIRED',
        statusCodes.badRequest,
        organisationPointer,
        organisationMessage,
        '#organisation'
      ]
    ])(
      'Should show %s on %s as a field error',
      async (code, status, pointer, message, href) => {
        stubApi({
          overrides: {
            'POST /v1/data-assets': () =>
              fieldErrorAnswer(status, code, pointer)
          }
        })

        const { response, $ } = await create(validAnswers)

        expect(response.statusCode).toBe(statusCodes.badRequest)
        expect(errorSummaryOf($)).toEqual([[message, href]])
      }
    )

    test('Should show the page for UNKNOWN_ORGANISATION as a field error, not as "Page not found", although the API says 404', async () => {
      stubApi({
        overrides: {
          'POST /v1/data-assets': () =>
            fieldErrorAnswer(
              statusCodes.notFound,
              'UNKNOWN_ORGANISATION',
              organisationPointer
            )
        }
      })

      const { response } = await create(validAnswers)

      expect(response.statusCode).toBe(statusCodes.badRequest)
    })
  })

  describe('When the API refuses for a reason the user cannot fix on the form', () => {
    test('Should show "You cannot create a data asset yet" when the API says the person is not registered (PERSON_NOT_REGISTERED)', async () => {
      stubApi({
        overrides: {
          'POST /v1/data-assets': () =>
            apiError(statusCodes.forbidden, 'PERSON_NOT_REGISTERED')
        }
      })

      const { response, $ } = await create(validAnswers)

      expect(response.statusCode).toBe(statusCodes.forbidden)
      expect(normalise($('h1').text())).toBe(
        'You cannot create a data asset yet'
      )
      expect($('.govuk-error-summary')).toHaveLength(0)
    })

    test('Should show "You cannot create a data asset", with a link to Report a problem, when no identifiers are left (IDENTIFIERS_EXHAUSTED)', async () => {
      stubApi({
        overrides: {
          'POST /v1/data-assets': () =>
            apiError(statusCodes.conflict, 'IDENTIFIERS_EXHAUSTED')
        }
      })

      const { response, $ } = await create(validAnswers)

      expect(response.statusCode).toBe(statusCodes.conflict)
      expect($('title').text()).toContain(
        `You cannot create a data asset – ${serviceName}`
      )
      expect(normalise($('h1').text())).toBe('You cannot create a data asset')
      expect(normalise($('main p.govuk-body').first().text())).toBe(
        'No data asset identifiers are left. Contact the catalogue team.'
      )
      expect($('main a.govuk-link').attr('href')).toBe('/report-a-problem')
    })

    test.each([
      ['DATA_STEWARD_ONLY', statusCodes.forbidden],
      ['FORBIDDEN', statusCodes.forbidden]
    ])('Should show "Page not found" for %s', async (code, status) => {
      stubApi({
        overrides: { 'POST /v1/data-assets': () => apiError(status, code) }
      })

      const { response, $ } = await create(validAnswers)

      expect(response.statusCode).toBe(statusCodes.notFound)
      expect(normalise($('h1').text())).toBe(notFoundTitle)
    })

    test.each([
      ['IDENTIFIER_IS_GENERATED', statusCodes.forbidden],
      ['UNKNOWN_MEMBER', statusCodes.badRequest],
      ['READ_ONLY', statusCodes.forbidden],
      ['USE_PUBLISH', statusCodes.forbidden],
      ['ID_MISMATCH', statusCodes.conflict],
      ['UNSUPPORTED_MEDIA_TYPE', statusCodes.unsupportedMediaType]
    ])(
      'Should show the problem page for %s, which only a defect in the UI causes',
      async (code, status) => {
        stubApi({
          overrides: { 'POST /v1/data-assets': () => apiError(status, code) }
        })

        const { response, $ } = await create(validAnswers)

        expect(response.statusCode).toBe(statusCodes.internalServerError)
        expect(normalise($('h1').text())).toBe(problemTitle)
      }
    )

    test('Should show the problem page, with status 429, when there are too many requests', async () => {
      stubApi({
        overrides: {
          'POST /v1/data-assets': () =>
            apiError(statusCodes.tooManyRequests, 'TOO_MANY_REQUESTS')
        }
      })

      const { response } = await create(validAnswers)

      expect(response.statusCode).toBe(statusCodes.tooManyRequests)
    })

    test('Should say the data asset may not have been created when the backend fails while saving', async () => {
      stubApi({
        overrides: {
          'POST /v1/data-assets': () =>
            apiError(statusCodes.internalServerError, 'UNEXPECTED')
        }
      })

      const { response, $ } = await create(validAnswers)

      expect(response.statusCode).toBe(statusCodes.serviceUnavailable)
      expect(normalise($('h1').text())).toBe(problemTitle)
      expect(normalise($('main p.govuk-body').first().text())).toBe(
        'Your data asset may not have been created. Check Your data assets before you try again.'
      )
    })

    test('Should say the same when the answer cannot be read, because it may have been saved', async () => {
      stubApi({
        overrides: {
          'POST /v1/data-assets': () => [
            '{"data": "not a data asset"}',
            {
              status: created,
              headers: { 'content-type': jsonApiMediaType }
            }
          ]
        }
      })

      const { response, $ } = await create(validAnswers)

      expect(response.statusCode).toBe(statusCodes.badGateway)
      expect(normalise($('main p.govuk-body').first().text())).toContain(
        'may not have been created'
      )
    })

    test('Should show the problem page, with no such sentence, when the organisations cannot be read', async () => {
      stubApi({
        overrides: {
          'GET /v1/organisations': () =>
            apiError(statusCodes.internalServerError, 'UNEXPECTED')
        }
      })

      const { response, $ } = await createBrowser(server).get(createAddress)

      expect(response.statusCode).toBe(statusCodes.serviceUnavailable)
      expect(normalise($('main p.govuk-body').first().text())).toBe(
        'Try again later.'
      )
    })
  })

  describe('Forms that were changed or are old (criterion 26)', () => {
    test('Should refuse a field the page does not have, with status 400, and send nothing', async () => {
      stubApi()

      const { response, $ } = await create({
        ...validAnswers,
        publicationState: 'PUBLISHED'
      })

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(normalise($('h1').text())).toBe(problemTitle)
      expect(posts()).toHaveLength(0)
      expect(logs.text()).toContain('form-refused')
    })

    test('Should refuse a field sent twice, where the page expects text', async () => {
      stubApi()

      const { response } = await create({
        ...validAnswers,
        titleName: ['One', 'Two']
      })

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(posts()).toHaveLength(0)
    })

    test('Should refuse a post with a missing or wrong CSRF token with status 403, and send nothing', async () => {
      stubApi()
      const browser = createBrowser(server)
      await browser.get(createAddress)

      const none = await browser.post(createAddress, validAnswers, {
        crumb: null
      })
      const wrong = await browser.post(createAddress, validAnswers, {
        crumb: 'no'
      })

      expect(none.response.statusCode).toBe(statusCodes.forbidden)
      expect(wrong.response.statusCode).toBe(statusCodes.forbidden)
      expect(normalise(none.$('h1').text())).toBe(problemTitle)
      expect(posts()).toHaveLength(0)
    })

    test('Should log no answer the user typed', async () => {
      stubApi({
        overrides: {
          'POST /v1/data-assets': () =>
            apiError(statusCodes.internalServerError, 'UNEXPECTED')
        }
      })

      await create({
        ...validAnswers,
        titleName: 'A made-up private title',
        description: 'A made-up private description'
      })

      expect(logs.text()).not.toContain('made-up private')
    })
  })

  describe('Accessibility', () => {
    test('Should have no problems axe can find on the page', async () => {
      stubApi()

      const { response } = await createBrowser(server).get(createAddress)

      await expectNoAccessibilityViolations(response.payload)
    })

    test('Should have no problems axe can find with errors', async () => {
      stubApi()

      const { response } = await create({
        titleName: '',
        description: '',
        organisation: ''
      })

      await expectNoAccessibilityViolations(response.payload)
    })

    test('Should have no problems axe can find on "You cannot create a data asset yet"', async () => {
      stubApi({ personId: null })

      const { response } = await createBrowser(server).get(createAddress)

      await expectNoAccessibilityViolations(response.payload)
    })

    test('Should have no problems axe can find on "You cannot create a data asset"', async () => {
      stubApi({
        overrides: {
          'POST /v1/data-assets': () =>
            apiError(statusCodes.conflict, 'IDENTIFIERS_EXHAUSTED')
        }
      })

      const { response } = await create(validAnswers)

      await expectNoAccessibilityViolations(response.payload)
    })
  })

  describe('An error that is not the API', () => {
    test('Should be rethrown, for the problem page, not shown as a refusal', async () => {
      const request = {
        app: { userCapabilities: { personId: ids.person } },
        payload: validAnswers,
        catalogueApi: {
          get: async () => ({
            body: {
              data: [
                {
                  type: 'organisations',
                  id: ids.agency,
                  attributes: { name: 'Example Agency' }
                }
              ]
            }
          }),
          post: async () => {
            throw new TypeError('A made-up fault')
          }
        }
      }

      await expect(createController.handler(request, {})).rejects.toThrow(
        'A made-up fault'
      )
    })
  })
})
