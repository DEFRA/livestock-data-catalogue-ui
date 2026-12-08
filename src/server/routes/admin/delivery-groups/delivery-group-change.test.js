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
import { apiError } from '#/test-helpers/catalogue-stubs.js'
import {
  deliveryGroupResource,
  deliveryGroupsPath,
  fieldErrorAnswer,
  ids,
  listAnswer,
  organisationResource,
  resourceAnswer
} from '#/test-helpers/records.js'

const address = `/admin/delivery-groups/${ids.deliveryGroup}`
const apiPath = `${deliveryGroupsPath}/${ids.deliveryGroup}`
const problemTitle = 'Sorry, there is a problem with the service'
const conflictTitle =
  'Someone else changed this delivery group after you opened this page'
const checkAgain = 'Check your answer, then save it again'
const openedAt = 3
const savedSince = 4
const maxName = 200
const maxDescription = 2000

const savedMessage = 'A catalogue administrator saved a change to the catalogue'

/** The lines logged about a save: there is at most one for each save */
function savedLines(logs) {
  return logs.entries.filter(({ args }) => args[1] === savedMessage)
}

const fields = [
  ['name', 'Delivery group name', 'name'],
  ['description', 'Description of the delivery group (optional)', 'description']
]

const current = deliveryGroupResource({ description: 'A made-up group' })

describe('Change a delivery group (S04)', () => {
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
            organisationResource({ id: ids.agency, name: 'Example Agency' })
          ]),
        [`GET ${apiPath}`]: () => resourceAnswer(saved, revision),
        [`PATCH ${apiPath}`]: async (request) => {
          sent = {
            body: await request.json(),
            ifMatch: request.headers.get('if-match')
          }
          return resourceAnswer(
            deliveryGroupResource({
              name: sent.body.data.attributes?.name ?? 'Example Delivery Group'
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
      { revision: String(openedAt), ...answers, ...extra }
    )
  }

  function errorSummaryOf($) {
    return $('.govuk-error-summary__list a')
      .toArray()
      .map((link) => [normalise($(link).text()), $(link).attr('href')])
  }

  describe('The pages', () => {
    test.each(fields)(
      'Should ask the question on %s as the heading, with the delivery group as the caption',
      async (slug, question) => {
        const { response, $ } = await createBrowser(server).get(
          `${address}/${slug}`
        )

        expect(response.statusCode).toBe(statusCodes.ok)
        expect($('title').text()).toContain(
          `${question} – Livestock Data Catalogue`
        )
        expect(normalise($('.govuk-caption-l').text())).toBe(
          'Example Delivery Group'
        )
        expect($('h1')).toHaveLength(1)
        expect(normalise($('h1').text())).toBe(question)
        expect(
          $('h1 label, h1 legend, legend h1, label h1').length
        ).toBeGreaterThan(0)
        expect($('.govuk-back-link').attr('href')).toBe(address)
        expect(normalise($('button.govuk-button').text())).toBe(
          'Save delivery group'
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
        expect($('main form').attr('novalidate')).toBeDefined()
      }
    )

    test('Should show the current answers', async () => {
      const get = async (slug) =>
        (await createBrowser(server).get(`${address}/${slug}`)).$

      expect((await get('name'))('#name').val()).toBe('Example Delivery Group')
      expect((await get('description'))('#description').text()).toBe(
        'A made-up group'
      )
    })

    test('Should say not to include personal data on the description page', async () => {
      const { $ } = await createBrowser(server).get(`${address}/description`)

      expect(normalise($('#description-hint').text())).toBe(
        'Do not include personal data or anything above OFFICIAL'
      )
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

    test.each([
      ['the organisation, which never changes', `${address}/organisation`],
      ['an ID that is not a UUID', '/admin/delivery-groups/nope/name'],
      ['a question the page does not have', `${address}/colour`]
    ])('Should show "Page not found" for %s', async (_name, url) => {
      const { response, $ } = await createBrowser(server).get(url)

      expect(response.statusCode).toBe(statusCodes.notFound)
      expect(normalise($('h1').text())).toBe('Page not found')
    })

    test('Should show "Page not found" when the API says there is no such delivery group', async () => {
      stubApi({ [`GET ${apiPath}`]: () => apiError(404, 'NOT_FOUND') })
      const { response, $ } = await createBrowser(server).get(`${address}/name`)

      expect(response.statusCode).toBe(statusCodes.notFound)
      expect(normalise($('h1').text())).toBe('Page not found')
    })

    test('Should show the problem page when the API sends no revision', async () => {
      revision = null
      stubApi()
      const { response, $ } = await createBrowser(server).get(`${address}/name`)

      expect(response.statusCode).toBe(statusCodes.badGateway)
      expect(normalise($('h1').text())).toBe(problemTitle)
    })
  })

  describe('Rename a Delivery Group', () => {
    test('Should change the name, sending the revision as If-Match and no organisation, and show it on the delivery group', async () => {
      const browser = createBrowser(server)
      await browser.get(`${address}/name`)

      const { response } = await browser.post(`${address}/name`, {
        revision: String(openedAt),
        name: '  Example Livestock Delivery Group  '
      })

      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(response.headers.location).toBe(address)
      expect(sent.ifMatch).toBe(`"${openedAt}"`)
      expect(sent.body).toEqual({
        data: {
          type: 'deliveryGroups',
          id: ids.deliveryGroup,
          attributes: { name: 'Example Livestock Delivery Group' }
        }
      })
      const { $ } = await browser.get(address)
      const banner = $('.govuk-notification-banner--success')
      expect(
        normalise(banner.find('.govuk-notification-banner__title').text())
      ).toBe('Success')
      expect(
        normalise(banner.find('.govuk-notification-banner__heading').text())
      ).toBe(
        'Delivery group changed. Its name is Example Livestock Delivery Group'
      )
      const again = await browser.get(address)
      expect(again.$('.govuk-notification-banner')).toHaveLength(0)
    })

    test('Should change the description', async () => {
      const { response } = await change('description', {
        description: 'A new made-up description'
      })

      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(sent.body.data.attributes).toEqual({
        description: 'A new made-up description'
      })
    })

    test('Should remove the description, with null, when it is left blank', async () => {
      const { response } = await change('description', { description: '   ' })

      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(sent.body.data.attributes).toEqual({ description: null })
    })

    test('Should count a line break as one character and send it as \\n', async () => {
      const description = `${'line\r\n'.repeat(399)}lines`

      await change('description', { description })

      expect(sent.body.data.attributes.description).toHaveLength(maxDescription)
      expect(sent.body.data.attributes.description).not.toContain('\r')
    })

    test('Should forget the cached delivery group names, so the change shows at once', async () => {
      const client = {
        get: vi.fn(async () => ({ body: { data: [deliveryGroupResource()] } }))
      }
      await getRecordNames(client, deliveryGroupsPath)
      await getRecordNames(client, deliveryGroupsPath)
      expect(client.get).toHaveBeenCalledTimes(1)

      const browser = createBrowser(server)
      await browser.get(`${address}/name`)
      await browser.post(`${address}/name`, {
        revision: String(openedAt),
        name: 'Example Livestock Delivery Group'
      })
      await getRecordNames(client, deliveryGroupsPath)

      expect(client.get).toHaveBeenCalledTimes(2)
    })
  })

  describe('Problems with the answers', () => {
    test.each([
      ['name', { name: '' }, "Enter the delivery group's name", '#name'],
      [
        'name',
        { name: 'n'.repeat(maxName + 1) },
        'Name must be 200 characters or fewer',
        '#name'
      ],
      [
        'description',
        { description: 'd'.repeat(maxDescription + 1) },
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
        expect(normalise($('.govuk-caption-l').text())).toBe(
          'Example Delivery Group'
        )
        expect($('input[name="revision"]').attr('value')).toBe(String(openedAt))
        expect(patches()).toHaveLength(0)
      }
    )

    test('Should treat a question left out of the form as blank', async () => {
      const { response, $ } = await createBrowser(server).submit(
        `${address}/name`,
        `${address}/name`,
        { revision: String(openedAt) }
      )

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(errorSummaryOf($)).toEqual([
        ["Enter the delivery group's name", '#name']
      ])
      expect(patches()).toHaveLength(0)
    })

    test('Should keep the answer that was typed', async () => {
      const { $ } = await change('name', { name: 'n'.repeat(maxName + 1) })

      expect($('#name').val()).toBe('n'.repeat(maxName + 1))
    })

    test('Should have no accessibility problems with an error', async () => {
      const { response } = await change('name', { name: '' })

      await expectNoAccessibilityViolations(response.payload)
    })
  })

  describe('Problems the API finds', () => {
    test.each([
      [
        'Delivery Group names are unique, ignoring case: NAME_IN_USE',
        'name',
        409,
        'NAME_IN_USE',
        '/data/attributes/name',
        'A delivery group with this name already exists',
        '#name',
        { name: 'Taken' }
      ],
      [
        'REQUIRED name',
        'name',
        400,
        'REQUIRED',
        '/data/attributes/name',
        "Enter the delivery group's name",
        '#name',
        { name: 'Something' }
      ],
      [
        'TOO_LONG description',
        'description',
        400,
        'TOO_LONG',
        '/data/attributes/description',
        'Description must be 2,000 characters or fewer',
        '#description',
        { description: 'Something' }
      ]
    ])(
      'Should show %s as a message on the field',
      async (_name, slug, status, code, pointer, message, anchor, answers) => {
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

    test('Should show "Page not found" when the delivery group has gone', async () => {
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
        'a read-only member, which the UI never sends',
        () =>
          fieldErrorAnswer(
            403,
            'READ_ONLY',
            '/data/relationships/organisation'
          ),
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
        deliveryGroupResource({ name: 'Their name' })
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
      expect(normalise($('.govuk-caption-l').text())).toBe('Their name')
      expect(patches()).toHaveLength(1)
    })

    test('Should link the summary to the first field, with no message on the field, when the saved value is the same', async () => {
      const { $ } = await lose(
        'name',
        { name: 'Example Delivery Group' },
        deliveryGroupResource({ description: 'Changed elsewhere' })
      )

      expect(errorSummaryOf($)).toEqual([[checkAgain, '#name']])
      expect($('#name-error')).toHaveLength(0)
      expect($('input[name="revision"]').attr('value')).toBe(String(savedSince))
    })

    test('Should say the description was removed when someone else removed it', async () => {
      const { $ } = await lose(
        'description',
        { description: 'Mine' },
        deliveryGroupResource()
      )

      expect(errorSummaryOf($)).toEqual([
        [`Someone else removed this. ${checkAgain}`, '#description']
      ])
    })

    test('Should cut a long saved value', async () => {
      const { $ } = await lose(
        'description',
        { description: 'Mine' },
        deliveryGroupResource({ description: `${'word '.repeat(100)}end` })
      )

      expect(errorSummaryOf($)[0][0].length).toBeLessThan(300)
    })

    test('Should have no accessibility problems', async () => {
      const { response } = await lose(
        'name',
        { name: 'My name' },
        deliveryGroupResource({ name: 'Their name' })
      )

      await expectNoAccessibilityViolations(response.payload)
    })

    test('Should let the user save again with the new revision', async () => {
      const { browser } = await lose(
        'name',
        { name: 'My name' },
        deliveryGroupResource({ name: 'Their name' })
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

  describe('What is logged when a change is saved', () => {
    test('Should log one info line, with the type and ID of the delivery group only', async () => {
      await change('name', { name: 'Distinctive New Name' })
      await change('description', {
        description: 'Distinctive new description'
      })

      const lines = savedLines(logs)
      expect(lines).toHaveLength(2)
      expect(lines[0].level).toBe('info')
      expect(lines[0].args[0]).toEqual({
        event: {
          kind: 'event',
          category: ['database'],
          type: ['change'],
          action: 'delivery-group-changed',
          outcome: 'success'
        },
        record: { type: 'deliveryGroups', id: ids.deliveryGroup }
      })
      expect(logs.text()).not.toContain('Distinctive')
    })

    test('Should log no save when the answer is wrong, the API refuses it, or someone else changed it first', async () => {
      await change('name', { name: '' })
      stubApi({
        [`PATCH ${apiPath}`]: () => apiError(412, 'REVISION_MISMATCH')
      })
      await change('name', { name: 'Another' })
      stubApi({
        [`PATCH ${apiPath}`]: () =>
          fieldErrorAnswer(409, 'NAME_IN_USE', '/data/attributes/name')
      })
      await change('name', { name: 'Taken' })

      expect(savedLines(logs)).toHaveLength(0)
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
        const answers = { name: 'Example Livestock Delivery Group' }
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

    test.each([
      ['a field the page does not have', { description: 'Not on this page' }],
      ['the organisation, which cannot change', { organisation: ids.agency }]
    ])('Should refuse %s', async (_name, extra) => {
      const { response } = await change('name', { name: 'Another' }, extra)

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
        '/admin/delivery-groups/nope/name',
        {
          revision: '1',
          name: 'Another'
        }
      )

      expect(response.statusCode).toBe(statusCodes.notFound)
    })

    test('Should log no answer', async () => {
      const secret = 'Distinctive Delivery Group Name'
      await change('name', { name: secret })
      await change('name', { name: secret }, { description: 'x' })
      saved = deliveryGroupResource({ name: `${secret} Two` })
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
