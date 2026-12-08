import { vi } from 'vitest'

import { statusCodes } from '#/server/common/constants/status-codes.js'
import { getRecordNames } from '#/server/common/helpers/catalogue-api/record-names.js'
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
  deliveryGroupResource,
  deliveryGroupsPath,
  fieldErrorAnswer,
  ids,
  listAnswer,
  organisationResource,
  resourceAnswer
} from '#/test-helpers/records.js'

const listAddress = '/admin/delivery-groups'
const addAddress = `${listAddress}/add`
const problemTitle = 'Sorry, there is a problem with the service'
const nameMessage = "Enter the delivery group's name"
const organisationMessage = 'Select the organisation'
const namePointer = '/data/attributes/name'
const organisationPointer = '/data/relationships/organisation'
const fullPageSize = 100
const created = 201
const payloadTooLarge = 413
const maxDescription = 2000
const maxName = 200
const manyOrganisationsCount = 120

const savedMessage = 'A catalogue administrator saved a change to the catalogue'

/** The lines logged about a save: there is at most one for each save */
function savedLines(logs) {
  return logs.entries.filter(({ args }) => args[1] === savedMessage)
}

const validAnswers = {
  name: 'Example Livestock Delivery Group',
  organisation: ids.department,
  description: 'A made-up delivery group'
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

describe('Add a delivery group (S04)', () => {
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
            }),
            organisationResource({
              id: ids.agency,
              name: 'Example Agency',
              parent: ids.department
            })
          ]),
        'POST /v1/delivery-groups': async (request) => {
          sent = await request.json()
          return resourceAnswer(
            deliveryGroupResource({ name: sent.data.attributes.name }),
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

  function postsToDeliveryGroups() {
    return backendRequests().filter(
      (request) =>
        request.method === 'POST' &&
        new URL(request.url).pathname === deliveryGroupsPath
    )
  }

  function add(fields) {
    return createBrowser(server).submit(addAddress, addAddress, fields)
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
        'Add a delivery group – Livestock Data Catalogue'
      )
      expect(normalise($('h1').text())).toBe('Add a delivery group')
      expect(normalise($('label[for="name"]').text())).toBe('Name')
      expect(normalise($('fieldset:has(#organisation) legend').text())).toBe(
        'Which organisation is it in?'
      )
      expect(normalise($('label[for="description"]').text())).toBe(
        'Description (optional)'
      )
      expect(normalise($('#description-hint').text())).toBe(
        'Do not include personal data or anything above OFFICIAL'
      )
      expect($('textarea#description').attr('maxlength')).toBeUndefined()
      expect($('.govuk-character-count').attr('data-maxlength')).toBe(
        String(maxDescription)
      )
      expect(normalise($('button.govuk-button').text())).toBe(
        'Save delivery group'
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

    test('Should offer every organisation as a radio, with none chosen and no "None"', async () => {
      const { $ } = await createBrowser(server).get(addAddress)

      const labels = $('input[name="organisation"]')
        .toArray()
        .map((radio) =>
          normalise($(`label[for="${$(radio).attr('id')}"]`).text())
        )
      expect(labels).toEqual(['Example Department', 'Example Agency'])
      expect($('input[name="organisation"]:checked')).toHaveLength(0)
      expect($('.govuk-radios__divider')).toHaveLength(0)
    })

    test('Should offer every organisation when there are more than 100 (UD24)', async () => {
      const everyone = manyOrganisations(manyOrganisationsCount)
      stubApi({
        'GET /v1/organisations': (request) => {
          const page = Number(queryOf(request).get('page[number]') ?? 1)
          const first = (page - 1) * fullPageSize
          return listAnswer(everyone.slice(first, first + fullPageSize), {
            page,
            totalPages: 2,
            total: everyone.length,
            size: fullPageSize
          })
        }
      })
      const { $ } = await createBrowser(server).get(addAddress)

      expect($('input[name="organisation"]')).toHaveLength(
        manyOrganisationsCount
      )
      expect($('input[name="organisation"]').last().attr('value')).toBe(
        everyone.at(-1).id
      )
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

  describe('Create a Delivery Group within DDTS', () => {
    test('Should save the delivery group with its name, description and organisation, and show it on the list', async () => {
      const browser = createBrowser(server)
      await browser.get(addAddress)

      const { response } = await browser.post(addAddress, validAnswers)

      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(response.headers.location).toBe(listAddress)
      expect(sent).toEqual({
        data: {
          type: 'deliveryGroups',
          attributes: {
            name: 'Example Livestock Delivery Group',
            description: 'A made-up delivery group'
          },
          relationships: {
            organisation: {
              data: { type: 'organisations', id: ids.department }
            }
          }
        }
      })
      const [post] = postsToDeliveryGroups()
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
      ).toBe(
        'Delivery group added. Its name is Example Livestock Delivery Group'
      )
      expect(
        banner.nextAll('h1').length + banner.next('h1').length
      ).toBeGreaterThan(0)
      expect(second.$('.govuk-notification-banner')).toHaveLength(0)
    })

    test('Should leave out a description left blank, and trim every answer', async () => {
      const { response } = await add({
        name: '  Example Delivery Group  ',
        organisation: ids.agency,
        description: '   '
      })

      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(sent.data.attributes).toEqual({ name: 'Example Delivery Group' })
    })

    test('Should let an organisation have several delivery groups', async () => {
      const browser = createBrowser(server)
      await browser.get(addAddress)
      await browser.post(addAddress, { ...validAnswers, name: 'First' })
      await browser.post(addAddress, { ...validAnswers, name: 'Second' })

      expect(postsToDeliveryGroups()).toHaveLength(2)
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

    test('Should accept answers of exactly the longest length', async () => {
      const { response } = await add({
        ...validAnswers,
        name: 'n'.repeat(maxName),
        description: 'd'.repeat(maxDescription)
      })

      expect(response.statusCode).toBe(statusCodes.seeOther)
    })

    test('Should forget the cached delivery group names, so the new delivery group shows at once', async () => {
      const client = {
        get: vi.fn(async () => ({ body: { data: [deliveryGroupResource()] } }))
      }
      await getRecordNames(client, deliveryGroupsPath)
      await getRecordNames(client, deliveryGroupsPath)
      expect(client.get).toHaveBeenCalledTimes(1)

      const browser = createBrowser(server)
      await browser.get(addAddress)
      await browser.post(addAddress, validAnswers)
      await getRecordNames(client, deliveryGroupsPath)

      expect(client.get).toHaveBeenCalledTimes(2)
    })

    test('Should keep the cached delivery group names when the save is refused', async () => {
      const client = {
        get: vi.fn(async () => ({ body: { data: [deliveryGroupResource()] } }))
      }
      await getRecordNames(client, deliveryGroupsPath)

      await add({ ...validAnswers, name: '' })
      await getRecordNames(client, deliveryGroupsPath)

      expect(client.get).toHaveBeenCalledTimes(1)
    })
  })

  describe('Problems with the answers', () => {
    test.each([
      ['no name', { name: '' }, nameMessage, '#name'],
      ['a blank name', { name: '   ' }, nameMessage, '#name'],
      [
        'a name of 201 characters',
        { name: 'n'.repeat(maxName + 1) },
        'Name must be 200 characters or fewer',
        '#name'
      ],
      [
        'no organisation',
        { organisation: undefined },
        organisationMessage,
        '#organisation'
      ],
      [
        'an organisation the page did not offer',
        { organisation: '00000000-0000-4000-8000-000000000999' },
        organisationMessage,
        '#organisation'
      ],
      [
        'a description of 2,001 characters',
        { description: 'd'.repeat(maxDescription + 1) },
        'Description must be 2,000 characters or fewer',
        '#description'
      ]
    ])(
      'Should show the GOV.UK error pattern for %s, and send nothing to the API',
      async (_name, change, message, anchor) => {
        const answers = { ...validAnswers, ...change }
        if (change.organisation === undefined && 'organisation' in change) {
          delete answers.organisation
        }

        const { response, $ } = await add(answers)

        expect(response.statusCode).toBe(statusCodes.badRequest)
        expect($('title').text()).toContain('Error: Add a delivery group')
        expect(normalise($('.govuk-error-summary__title').text())).toBe(
          'There is a problem'
        )
        expect(errorSummaryOf($)).toEqual([[message, anchor]])
        expect(normalise($(`${anchor}-error`).text())).toBe(`Error: ${message}`)
        expect(postsToDeliveryGroups()).toHaveLength(0)
      }
    )

    test('Should refuse a description of 2,001 characters with line breaks, counted as the API does', async () => {
      const description = `${'line\r\n'.repeat(399)}lines!`

      const { response, $ } = await add({ ...validAnswers, description })

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(errorSummaryOf($)).toEqual([
        ['Description must be 2,000 characters or fewer', '#description']
      ])
    })

    test('Should list every problem at once, in the order of the page, and keep the answers', async () => {
      const { response, $ } = await add({
        name: '',
        organisation: 'nobody',
        description: 'd'.repeat(maxDescription + 1)
      })

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(errorSummaryOf($).map(([, href]) => href)).toEqual([
        '#name',
        '#organisation',
        '#description'
      ])
      expect($('#description').text()).toBe('d'.repeat(maxDescription + 1))
    })

    test('Should keep the chosen organisation when another answer is wrong', async () => {
      const { $ } = await add({ ...validAnswers, name: '' })

      expect($('input[name="organisation"]:checked').val()).toBe(ids.department)
      expect($('#description').text()).toBe('A made-up delivery group')
    })

    test('Should write the answers back as text, never as markup', async () => {
      const { response, $ } = await add({
        ...validAnswers,
        name: '',
        description: '<script>alert(1)</script>'
      })

      expect(response.payload).not.toContain('<script>alert(1)')
      expect($('#description').text()).toBe('<script>alert(1)</script>')
    })

    test('Should have no accessibility problems with errors', async () => {
      const { response } = await add({ ...validAnswers, name: '' })

      await expectNoAccessibilityViolations(response.payload)
    })
  })

  describe('Problems the API finds', () => {
    test.each([
      [
        'Delivery Group names are unique, ignoring case: NAME_IN_USE',
        'NAME_IN_USE',
        409,
        namePointer,
        'A delivery group with this name already exists',
        '#name'
      ],
      [
        'Reject a Delivery Group missing a mandatory attribute: REQUIRED name',
        'REQUIRED',
        400,
        namePointer,
        nameMessage,
        '#name'
      ],
      [
        'Reject a Delivery Group missing a mandatory attribute: REQUIRED organisation',
        'REQUIRED',
        400,
        `${organisationPointer}/data`,
        organisationMessage,
        '#organisation'
      ],
      [
        'TOO_LONG',
        'TOO_LONG',
        400,
        namePointer,
        'Name must be 200 characters or fewer',
        '#name'
      ],
      [
        'Reject an unknown Organisation: UNKNOWN_ORGANISATION',
        'UNKNOWN_ORGANISATION',
        404,
        organisationPointer,
        organisationMessage,
        '#organisation'
      ],
      [
        'TOO_LONG description',
        'TOO_LONG',
        400,
        '/data/attributes/description',
        'Description must be 2,000 characters or fewer',
        '#description'
      ]
    ])(
      'Should show %s as a message on the field',
      async (_name, code, status, pointer, message, anchor) => {
        stubApi({
          'POST /v1/delivery-groups': () =>
            fieldErrorAnswer(status, code, pointer)
        })

        const { response, $ } = await add(validAnswers)

        expect(response.statusCode).toBe(statusCodes.badRequest)
        expect(errorSummaryOf($)).toEqual([[message, anchor]])
        expect($('#name').val()).toBe('Example Livestock Delivery Group')
        expect($('.govuk-notification-banner')).toHaveLength(0)
      }
    )

    test('Should have no accessibility problems with an error from the API', async () => {
      stubApi({
        'POST /v1/delivery-groups': () =>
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
      stubApi({ 'POST /v1/delivery-groups': answer })

      const { response, $ } = await add(validAnswers)

      expect(response.statusCode).toBe(status)
      expect(normalise($('h1').text())).toBe(problemTitle)
    })

    test('Should show "Page not found" when the API refuses the user', async () => {
      stubApi({ 'POST /v1/delivery-groups': () => apiError(403, 'FORBIDDEN') })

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
        expect(postsToDeliveryGroups()).toHaveLength(0)
      }
    )

    test('Should refuse a field the page does not have, log a security event, and send nothing to the API', async () => {
      const { response, $ } = await add({ ...validAnswers, owner: 'someone' })

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(normalise($('h1').text())).toBe(problemTitle)
      expect(postsToDeliveryGroups()).toHaveLength(0)
      expect(logs.text()).toContain('form-refused')
      expect(logs.text()).not.toContain('someone')
    })

    test('Should refuse a field that is sent twice', async () => {
      const { response } = await add({ ...validAnswers, name: ['A', 'B'] })

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(postsToDeliveryGroups()).toHaveLength(0)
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
      expect(postsToDeliveryGroups()).toHaveLength(0)
    })

    test('Should refuse a form that is too large', async () => {
      const { response } = await add({
        ...validAnswers,
        description: 'd'.repeat(20000)
      })

      expect(response.statusCode).toBe(payloadTooLarge)
      expect(postsToDeliveryGroups()).toHaveLength(0)
    })
  })

  describe('What is logged', () => {
    test('Should log one info line when a delivery group is added, with its type and ID only', async () => {
      await add(validAnswers)

      const lines = savedLines(logs)
      expect(lines).toHaveLength(1)
      expect(lines[0].level).toBe('info')
      expect(lines[0].args[0]).toEqual({
        event: {
          kind: 'event',
          category: ['database'],
          type: ['change'],
          action: 'delivery-group-added',
          outcome: 'success'
        },
        record: { type: 'deliveryGroups', id: ids.deliveryGroup }
      })
      expect(logs.text()).not.toContain(validAnswers.name)
      expect(logs.text()).not.toContain(validAnswers.description)
      expect(logs.text()).not.toContain(ids.department)
    })

    test.each([
      ['an answer is wrong', { name: '' }],
      ['a field is not one the page has', { owner: 'x' }]
    ])('Should log no save when %s', async (_name, change) => {
      await add({ ...validAnswers, ...change })

      expect(savedLines(logs)).toHaveLength(0)
    })

    test('Should log no save when the API refuses it', async () => {
      stubApi({ 'POST /v1/delivery-groups': () => apiError(500, 'UNEXPECTED') })
      await add(validAnswers)

      expect(savedLines(logs)).toHaveLength(0)
    })

    test('Should log no answer when a form is saved, refused or fails', async () => {
      const secret = 'Distinctive Delivery Group Name'
      await add({ ...validAnswers, name: secret })
      await add({ ...validAnswers, name: secret, owner: 'x' })
      stubApi({ 'POST /v1/delivery-groups': () => apiError(500, 'UNEXPECTED') })
      await add({ ...validAnswers, name: secret })

      expect(logs.entries.length).toBeGreaterThan(0)
      expect(logs.text()).not.toContain(secret)
    })
  })
})
