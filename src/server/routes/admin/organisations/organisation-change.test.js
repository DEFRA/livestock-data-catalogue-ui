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

const address = `/admin/organisations/${ids.agency}`
const apiPath = `/v1/organisations/${ids.agency}`
const problemTitle = 'Sorry, there is a problem with the service'
const conflictTitle =
  'Someone else changed this organisation after you opened this page'
const checkAgain = 'Check your answer, then save it again'
const openedAt = 3
const savedSince = 4
const websiteMessage =
  'Enter the website address in the correct format, like https://www.example.com'

const fields = [
  ['name', 'Organisation name', 'name'],
  [
    'abbreviated-name',
    'Abbreviated name of the organisation (optional)',
    'abbreviatedName'
  ],
  ['type', 'Type of organisation', 'organisationType'],
  ['parent', 'Parent organisation', 'parentOrganisation'],
  ['website', 'Organisation website (optional)', 'websiteReference'],
  ['description', 'Description of the organisation (optional)', 'description']
]

const current = organisationResource({
  description: 'A made-up agency',
  website: 'https://www.example.gov.uk/agency'
})

describe('Change an organisation (S01, S02)', () => {
  let server
  let logs
  let sent
  let saved
  let revision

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
              id: ids.inspectorate,
              name: 'Example Inspectorate',
              parent: null
            }),
            current
          ]),
        [`GET ${apiPath}`]: () => resourceAnswer(saved, revision),
        [`PATCH ${apiPath}`]: async (request) => {
          sent = {
            body: await request.json(),
            ifMatch: request.headers.get('if-match')
          }
          return resourceAnswer(
            organisationResource({
              name: sent.body.data.attributes?.name ?? 'Example Agency'
            }),
            revision + 1
          )
        },
        ...overrides
      })
    )
  }

  beforeEach(() => {
    sent = undefined
    saved = current
    revision = openedAt
    logs.clear()
    clearReferenceDataCache()
    stubApi()
  })

  function patches() {
    return backendRequests().filter((request) => request.method === 'PATCH')
  }

  function change(slug, answers, extra = {}) {
    return createBrowser(server).submit(
      `${address}/${slug}`,
      `${address}/${slug}`,
      {
        revision: String(openedAt),
        ...answers,
        ...extra
      }
    )
  }

  function errorSummaryOf($) {
    return $('.govuk-error-summary__list a')
      .toArray()
      .map((link) => [normalise($(link).text()), $(link).attr('href')])
  }

  describe('The pages', () => {
    test.each(fields)(
      'Should ask the question on %s as the heading, with the organisation as the caption',
      async (slug, question) => {
        const { response, $ } = await createBrowser(server).get(
          `${address}/${slug}`
        )

        expect(response.statusCode).toBe(statusCodes.ok)
        expect($('title').text()).toContain(
          `${question} – Livestock Data Catalogue`
        )
        expect(normalise($('.govuk-caption-l').text())).toBe('Example Agency')
        expect($('h1')).toHaveLength(1)
        expect(normalise($('h1').text())).toBe(question)
        expect(
          $('h1 label, h1 legend, legend h1, label h1').length
        ).toBeGreaterThan(0)
        expect($('.govuk-back-link').attr('href')).toBe(address)
        expect(normalise($('main button.govuk-button').text())).toBe(
          'Save organisation'
        )
      }
    )

    test.each(fields)(
      'Should send the revision it was opened at, in a hidden field, on %s',
      async (slug) => {
        const browser = createBrowser(server)
        const { $ } = await browser.get(`${address}/${slug}`)

        expect($('form input[name="revision"]').attr('type')).toBe('hidden')
        expect($('form input[name="revision"]').attr('value')).toBe(
          String(openedAt)
        )
        expect($('form input[name="crumb"]').attr('value')).toBe(
          browser.jar.crumb
        )
        expect($('main form').attr('method')).toBe('post')
      }
    )

    test('Should show the current answers', async () => {
      const get = async (slug) =>
        (await createBrowser(server).get(`${address}/${slug}`)).$

      expect((await get('name'))('#name').val()).toBe('Example Agency')
      expect((await get('abbreviated-name'))('#abbreviatedName').val()).toBe(
        'EA'
      )
      expect((await get('website'))('#websiteReference').val()).toBe(
        'https://www.example.gov.uk/agency'
      )
      expect((await get('description'))('#description').text().trim()).toBe(
        'A made-up agency'
      )
      const type = await get('type')
      expect(type('input[name="organisationType"]:checked').val()).toBe(
        'EXECUTIVE_AGENCY'
      )
      const parent = await get('parent')
      expect(parent('input[name="parentOrganisation"]:checked').val()).toBe(
        ids.department
      )
    })

    test('Should choose "None" when the organisation has no parent', async () => {
      saved = organisationResource({ parent: null })
      const { $ } = await createBrowser(server).get(`${address}/parent`)

      expect($('input[name="parentOrganisation"]:checked').val()).toBe('none')
    })

    test('Should offer every organisation as the parent, then "None"', async () => {
      const { $ } = await createBrowser(server).get(`${address}/parent`)

      const labels = $('input[name="parentOrganisation"]')
        .toArray()
        .map((input) =>
          normalise($(`label[for="${$(input).attr('id')}"]`).text())
        )
      expect(labels).toEqual([
        'Example Department',
        'Example Inspectorate',
        'Example Agency',
        'None'
      ])
    })

    test.each(fields)(
      'Should have no accessibility problems on %s',
      async (slug) => {
        const { response } = await createBrowser(server).get(
          `${address}/${slug}`
        )

        await expectNoAccessibilityViolations(response.payload)
      }
    )

    test('Should show "Page not found" for an ID that is not a UUID, or a question the page does not have', async () => {
      const notUuid = await createBrowser(server).get(
        '/admin/organisations/nope/name'
      )
      const noQuestion = await createBrowser(server).get(`${address}/colour`)

      expect(notUuid.response.statusCode).toBe(statusCodes.notFound)
      expect(noQuestion.response.statusCode).toBe(statusCodes.notFound)
    })

    test('Should show "Page not found" when the API says there is no such organisation', async () => {
      stubApi({ [`GET ${apiPath}`]: () => apiError(404, 'NOT_FOUND') })
      const { response } = await createBrowser(server).get(`${address}/name`)

      expect(response.statusCode).toBe(statusCodes.notFound)
    })

    test('Should show the problem page when the API sends no revision', async () => {
      stubApi({ [`GET ${apiPath}`]: () => resourceAnswer(current, null) })
      const { response, $ } = await createBrowser(server).get(`${address}/name`)

      expect(response.statusCode).toBe(statusCodes.badGateway)
      expect(normalise($('h1').text())).toBe(problemTitle)
    })
  })

  describe('Rename an Organisation, and change its type, parent, website and description', () => {
    test('Should change the name, sending the revision as If-Match, and show it on the organisation', async () => {
      const browser = createBrowser(server)
      await browser.get(`${address}/name`)

      const { response } = await browser.post(`${address}/name`, {
        revision: String(openedAt),
        name: '  Example Animal Agency  '
      })

      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(response.headers.location).toBe(address)
      expect(sent.ifMatch).toBe(`"${openedAt}"`)
      expect(sent.body).toEqual({
        data: {
          type: 'organisations',
          id: ids.agency,
          attributes: { name: 'Example Animal Agency' }
        }
      })
      const { $ } = await browser.get(address)
      const banner = $('.govuk-notification-banner--success')
      expect(
        normalise(banner.find('.govuk-notification-banner__title').text())
      ).toBe('Success')
      expect(
        normalise(banner.find('.govuk-notification-banner__heading').text())
      ).toBe('Organisation changed. Its name is Example Animal Agency')
      const again = await browser.get(address)
      expect(again.$('.govuk-notification-banner')).toHaveLength(0)
    })

    test.each([
      ['abbreviated-name', 'abbreviatedName'],
      ['website', 'websiteReference'],
      ['description', 'description']
    ])(
      'Should remove the answer, with null, when %s is left blank',
      async (slug, member) => {
        const { response } = await change(slug, { [member]: '   ' })

        expect(response.statusCode).toBe(statusCodes.seeOther)
        expect(sent.body.data.attributes).toEqual({ [member]: null })
      }
    )

    test('Should change the type', async () => {
      await change('type', { organisationType: 'GOVERNMENT_DEPARTMENT' })

      expect(sent.body.data).toEqual({
        type: 'organisations',
        id: ids.agency,
        relationships: {
          organisationType: {
            data: { type: 'organisationTypes', id: 'GOVERNMENT_DEPARTMENT' }
          }
        }
      })
    })

    test('Should change the parent', async () => {
      await change('parent', { parentOrganisation: ids.inspectorate })

      expect(sent.body.data.relationships).toEqual({
        parentOrganisation: {
          data: { type: 'organisations', id: ids.inspectorate }
        }
      })
    })

    test('Should remove the parent when "None" is chosen', async () => {
      await change('parent', { parentOrganisation: 'none' })

      expect(sent.body.data.relationships).toEqual({
        parentOrganisation: { data: null }
      })
    })

    test('Should change the website and the description', async () => {
      await change('website', {
        websiteReference: 'http://www.example.gov.uk/new'
      })
      expect(sent.body.data.attributes).toEqual({
        websiteReference: 'http://www.example.gov.uk/new'
      })

      await change('description', { description: 'A new description' })
      expect(sent.body.data.attributes).toEqual({
        description: 'A new description'
      })
    })

    test('Should count a line break as one character and send it as \\n', async () => {
      const description = `${'line\r\n'.repeat(399)}lines`

      const { response } = await change('description', { description })
      const tooLong = await change('description', {
        description: `${description}!`
      })

      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(sent.body.data.attributes.description).toBe(
        `${'line\n'.repeat(399)}lines`
      )
      expect(tooLong.response.statusCode).toBe(statusCodes.badRequest)
    })

    test('Should forget the cached organisation names, so the change shows at once', async () => {
      const browser = createBrowser(server)
      const nameReads = () =>
        backendRequests().filter(
          (request) =>
            new URL(request.url).pathname === '/v1/organisations' &&
            queryOf(request).get('page[size]') === '100'
        ).length
      await browser.get('/admin/organisations')
      const before = nameReads()
      await browser.get('/admin/organisations')
      const cached = nameReads()
      await browser.get(`${address}/name`)
      await browser.post(`${address}/name`, {
        revision: String(openedAt),
        name: 'Example Animal Agency'
      })
      await browser.get('/admin/organisations')

      expect(cached).toBe(before)
      expect(nameReads()).toBeGreaterThan(cached)
    })
  })

  describe('Problems with the answers', () => {
    test.each([
      ['name', { name: '' }, "Enter the organisation's name", '#name'],
      [
        'name',
        { name: 'n'.repeat(201) },
        'Name must be 200 characters or fewer',
        '#name'
      ],
      [
        'abbreviated-name',
        { abbreviatedName: 'a'.repeat(201) },
        'Abbreviated name must be 200 characters or fewer',
        '#abbreviatedName'
      ],
      ['type', {}, 'Select the type of organisation', '#organisationType'],
      [
        'type',
        { organisationType: 'CHARITY' },
        'Select the type of organisation',
        '#organisationType'
      ],
      [
        'parent',
        {},
        'Select the parent organisation, or select None',
        '#parentOrganisation'
      ],
      [
        'parent',
        { parentOrganisation: '00000000-0000-4000-8000-000000000999' },
        'Select the parent organisation, or select None',
        '#parentOrganisation'
      ],
      [
        'website',
        { websiteReference: 'www.example.gov.uk' },
        websiteMessage,
        '#websiteReference'
      ],
      [
        'description',
        { description: 'd'.repeat(2001) },
        'Description must be 2,000 characters or fewer',
        '#description'
      ]
    ])(
      'Should show the GOV.UK error pattern on %s, and send nothing to the API',
      async (slug, answers, message, anchor) => {
        const { response, $ } = await change(slug, answers)

        expect(response.statusCode).toBe(statusCodes.badRequest)
        expect($('title').text()).toContain('Error: ')
        expect(normalise($('.govuk-error-summary__title').text())).toBe(
          'There is a problem'
        )
        expect(errorSummaryOf($)).toEqual([[message, anchor]])
        expect(normalise($(`${anchor}-error`).text())).toBe(`Error: ${message}`)
        expect(normalise($('.govuk-caption-l').text())).toBe('Example Agency')
        expect($('input[name="revision"]').attr('value')).toBe(String(openedAt))
        expect(patches()).toHaveLength(0)
      }
    )

    test('Should keep the answer that was typed', async () => {
      const { $ } = await change('website', {
        websiteReference: 'not a website'
      })

      expect($('#websiteReference').val()).toBe('not a website')
    })

    test('Should have no accessibility problems with an error', async () => {
      const { response } = await change('name', { name: '' })

      await expectNoAccessibilityViolations(response.payload)
    })
  })

  describe('Problems the API finds', () => {
    test.each([
      [
        'name',
        409,
        'NAME_IN_USE',
        '/data/attributes/name',
        'An organisation with this name already exists',
        '#name',
        { name: 'Taken' }
      ],
      [
        'parent',
        422,
        'CIRCULAR_HIERARCHY',
        '/data/relationships/parentOrganisation',
        'Example Agency cannot be under itself or an organisation below it',
        '#parentOrganisation',
        { parentOrganisation: ids.inspectorate }
      ],
      [
        'parent',
        404,
        'UNKNOWN_PARENT_ORGANISATION',
        '/data/relationships/parentOrganisation',
        'Select the parent organisation, or select None',
        '#parentOrganisation',
        { parentOrganisation: ids.inspectorate }
      ],
      [
        'type',
        404,
        'UNKNOWN_CODE',
        '/data/relationships/organisationType',
        'Select the type of organisation',
        '#organisationType',
        { organisationType: 'GOVERNMENT_DEPARTMENT' }
      ],
      [
        'website',
        400,
        'INVALID_URI',
        '/data/attributes/websiteReference',
        websiteMessage,
        '#websiteReference',
        { websiteReference: 'https://www.example.gov.uk' }
      ]
    ])(
      'Should show %s %s as a message on the field',
      async (slug, status, code, pointer, message, anchor, answers) => {
        stubApi({
          [`PATCH ${apiPath}`]: () => fieldErrorAnswer(status, code, pointer)
        })

        const { response, $ } = await change(slug, answers)

        expect(response.statusCode).toBe(statusCodes.badRequest)
        expect(errorSummaryOf($)).toEqual([[message, anchor]])
        expect($('input[name="revision"]').attr('value')).toBe(String(openedAt))
        expect($('.govuk-notification-banner')).toHaveLength(0)
      }
    )

    test('Should show "Page not found" when the organisation has gone', async () => {
      stubApi({ [`PATCH ${apiPath}`]: () => apiError(404, 'NOT_FOUND') })
      const { response, $ } = await change('name', { name: 'Gone' })

      expect(response.statusCode).toBe(statusCodes.notFound)
      expect(normalise($('h1').text())).toBe('Page not found')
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
        'a field error for a member the page does not have',
        () => fieldErrorAnswer(409, 'NAME_IN_USE', '/data/attributes/other'),
        statusCodes.internalServerError
      ],
      [
        'a precondition the UI always meets',
        () => apiError(428, 'REVISION_REQUIRED'),
        statusCodes.internalServerError
      ]
    ])('Should show the problem page for %s', async (_name, answer, status) => {
      stubApi({ [`PATCH ${apiPath}`]: answer })

      const { response, $ } = await change('name', { name: 'Something' })

      expect(response.statusCode).toBe(status)
      expect(normalise($('h1').text())).toBe(problemTitle)
    })
  })

  describe('Someone else changed it first (412)', () => {
    /**
     * Opens the page at the first revision, then someone else saves a newer
     * one, then the user saves their answer.
     */
    async function lose(slug, answers, newlySaved) {
      const browser = createBrowser(server)
      await browser.get(`${address}/${slug}`)
      saved = newlySaved
      revision = savedSince
      stubApi({
        [`PATCH ${apiPath}`]: () => apiError(412, 'REVISION_MISMATCH')
      })
      const result = await browser.post(`${address}/${slug}`, {
        revision: String(openedAt),
        ...answers
      })
      return { ...result, browser }
    }

    test('Should show the page again with the answer kept, the new revision and the saved value in the message', async () => {
      const { response, $ } = await lose(
        'name',
        { name: 'My name' },
        organisationResource({ name: 'Their name' })
      )

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect($('title').text()).toContain('Error: ')
      expect(normalise($('.govuk-error-summary__title').text())).toBe(
        conflictTitle
      )
      expect(errorSummaryOf($)).toEqual([
        [`Someone else changed this to Their name. ${checkAgain}`, '#name']
      ])
      expect(normalise($('#name-error').text())).toBe(
        `Error: Someone else changed this to Their name. ${checkAgain}`
      )
      expect($('#name').val()).toBe('My name')
      expect($('input[name="revision"]').attr('value')).toBe(String(savedSince))
      expect(patches()).toHaveLength(1)
    })

    test('Should link the summary to the first field, with no message on the field, when the saved value is the same', async () => {
      const { $ } = await lose(
        'name',
        { name: 'Example Agency' },
        organisationResource({
          name: 'Example Agency',
          description: 'Changed elsewhere'
        })
      )

      expect(errorSummaryOf($)).toEqual([[checkAgain, '#name']])
      expect($('#name-error')).toHaveLength(0)
      expect($('input[name="revision"]').attr('value')).toBe(String(savedSince))
    })

    test('Should say the answer was removed when someone else removed it', async () => {
      const { $ } = await lose(
        'abbreviated-name',
        { abbreviatedName: 'Mine' },
        organisationResource({ abbreviatedName: null })
      )

      expect(errorSummaryOf($)).toEqual([
        [`Someone else removed this. ${checkAgain}`, '#abbreviatedName']
      ])
    })

    test('Should name the saved type and the saved parent', async () => {
      const type = await lose(
        'type',
        { organisationType: 'EXECUTIVE_AGENCY' },
        organisationResource({ typeCode: 'GOVERNMENT_DEPARTMENT' })
      )
      const parent = await lose(
        'parent',
        { parentOrganisation: ids.department },
        organisationResource({ parent: null })
      )

      expect(errorSummaryOf(type.$)[0][0]).toBe(
        `Someone else changed this to Government Department. ${checkAgain}`
      )
      expect(errorSummaryOf(parent.$)[0][0]).toBe(
        `Someone else changed this to None. ${checkAgain}`
      )
      expect(parent.$('input[name="parentOrganisation"]:checked').val()).toBe(
        ids.department
      )
    })

    test('Should say a name is not available when the saved type or parent is not in the lists', async () => {
      const type = await lose(
        'type',
        { organisationType: 'EXECUTIVE_AGENCY' },
        organisationResource({ typeCode: 'UNLISTED_TYPE' })
      )
      const parent = await lose(
        'parent',
        { parentOrganisation: ids.department },
        organisationResource({
          parent: '00000000-0000-4000-8000-000000000999'
        })
      )

      expect(errorSummaryOf(type.$)[0][0]).toBe(
        `Someone else changed this to Name not available. ${checkAgain}`
      )
      expect(errorSummaryOf(parent.$)[0][0]).toBe(
        `Someone else changed this to Name not available. ${checkAgain}`
      )
    })

    test('Should cut a long saved value', async () => {
      const { $ } = await lose(
        'description',
        { description: 'Mine' },
        organisationResource({ description: `${'word '.repeat(100)}end` })
      )

      expect(errorSummaryOf($)[0][0].length).toBeLessThan(300)
    })

    test('Should have no accessibility problems', async () => {
      const { response } = await lose(
        'name',
        { name: 'My name' },
        organisationResource({ name: 'Their name' })
      )

      await expectNoAccessibilityViolations(response.payload)
    })

    test('Should let the user save again with the new revision', async () => {
      const { browser } = await lose(
        'name',
        { name: 'My name' },
        organisationResource({ name: 'Their name' })
      )
      stubApi()
      revision = savedSince

      const { response } = await browser.post(`${address}/name`, {
        revision: String(savedSince),
        name: 'My name'
      })

      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(sent.ifMatch).toBe(`"${savedSince}"`)
    })
  })

  describe('Form checks', () => {
    test.each([
      ['no revision', undefined],
      ['an empty revision', ''],
      ['a revision of 0', '0'],
      ['a revision that is not a number', 'abc'],
      ['a revision with a sign', '-1'],
      ['a revision with a decimal', '1.5'],
      ['a revision of more than 15 digits', '1234567890123456']
    ])(
      'Should refuse %s, log a security event and send nothing to the API',
      async (_name, value) => {
        const answers = { name: 'Example Animal Agency' }
        if (value !== undefined) {
          answers.revision = value
        }

        const { response, $ } = await createBrowser(server).submit(
          `${address}/name`,
          `${address}/name`,
          answers
        )

        expect(response.statusCode).toBe(statusCodes.badRequest)
        expect(normalise($('h1').text())).toBe(problemTitle)
        expect(patches()).toHaveLength(0)
        expect(logs.text()).toContain('form-refused')
      }
    )

    test('Should refuse a field the page does not have', async () => {
      const { response } = await change(
        'name',
        { name: 'Another' },
        { description: 'Not on this page' }
      )

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(patches()).toHaveLength(0)
    })

    test('Should refuse a POST without the CSRF token', async () => {
      const browser = createBrowser(server)
      await browser.get(`${address}/name`)

      const { response } = await browser.post(
        `${address}/name`,
        { revision: String(openedAt), name: 'Another' },
        { crumb: null }
      )

      expect(response.statusCode).toBe(statusCodes.forbidden)
      expect(patches()).toHaveLength(0)
    })

    test('Should show "Page not found" for a POST to an ID that is not a UUID', async () => {
      const browser = createBrowser(server)
      await browser.get(`${address}/name`)

      const { response } = await browser.post(
        '/admin/organisations/nope/name',
        {
          revision: '1',
          name: 'Another'
        }
      )

      expect(response.statusCode).toBe(statusCodes.notFound)
    })

    test('Should log no answer', async () => {
      const secret = 'Distinctive Organisation Name'
      await change('name', { name: secret })
      await change('name', { name: secret, description: 'x' })
      saved = organisationResource({ name: `${secret} Two` })
      revision = savedSince
      stubApi({
        [`PATCH ${apiPath}`]: () => apiError(412, 'REVISION_MISMATCH')
      })
      await change('name', { name: secret })

      expect(logs.entries.length).toBeGreaterThan(0)
      expect(logs.text()).not.toContain(secret)
    })
  })
})
