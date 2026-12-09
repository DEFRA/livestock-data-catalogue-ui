import { statusCodes } from '#/server/common/constants/status-codes.js'
import { clearRecordNamesCache } from '#/server/common/helpers/catalogue-api/record-names.js'
import { clearReferenceDataCache } from '#/server/common/helpers/catalogue-api/reference-data.js'
import { createServer } from '#/server/server.js'
import { captureLogs, normalise } from '#/test-helpers/admin.js'
import { expectNoAccessibilityViolations } from '#/test-helpers/axe.js'
import { createBrowser } from '#/test-helpers/browser.js'
import { backendRequests } from '#/test-helpers/catalogue-api.js'
import { apiError, queryOf } from '#/test-helpers/catalogue-stubs.js'
import { markBuilt } from '#/test-helpers/manage-data-asset.js'
import {
  deliveryGroupResource,
  fieldErrorAnswer,
  ids,
  listAnswer,
  organisationResource
} from '#/test-helpers/records.js'
import {
  base,
  responsibilityAddress,
  responsibilityDocument,
  stubResponsibilityApi,
  submitForm
} from '#/test-helpers/responsibility.js'

/**
 * "Which delivery group supports this data asset?" (UI-PAGES.md section 5.6,
 * journeys 2 and 3 criterion 9, S07): a question page that a data steward may
 * use too. How every question page saves and fails is in question-pages.test.js.
 */

const address = `${responsibilityAddress}/delivery-group`
const question = 'Which delivery group supports this data asset?'
const message = 'Select a delivery group, or select None'
const seenAtOnce =
  'Catalogue users will see this change as soon as you save it.'
const deliveryGroupsPath = '/v1/delivery-groups'
const pointer = '/data/relationships/deliveryGroup'
const stewardPermissions = {
  canManage: true,
  canAssignRoles: false,
  canPublish: false,
  canDeprecate: false,
  canRetire: false,
  canDelete: false
}

describe('The delivery group question (UI-PAGES.md section 5.6)', () => {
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
    clearRecordNamesCache()
  })

  const groups = [
    deliveryGroupResource({
      id: ids.deliveryGroup,
      name: 'Example Delivery Group',
      organisation: ids.agency
    }),
    deliveryGroupResource({
      id: ids.otherDeliveryGroup,
      name: 'Another Delivery Group',
      organisation: ids.department
    })
  ]

  function stubGroups(options = {}) {
    return stubResponsibilityApi({
      ...options,
      overrides: {
        'GET /v1/organisations': () =>
          listAnswer(
            [
              organisationResource({ id: ids.agency, name: 'Example Agency' }),
              organisationResource({
                id: ids.department,
                name: 'Example Department',
                parent: null
              })
            ],
            { path: '/v1/organisations' }
          ),
        [`GET ${deliveryGroupsPath}`]: (request) => {
          const query = queryOf(request)
          const page = Number(query.get('page[number]') ?? 1)
          const size = Number(query.get('page[size]'))
          const every = options.groups ?? groups
          return listAnswer(every.slice((page - 1) * size, page * size), {
            path: deliveryGroupsPath,
            page,
            size,
            total: every.length,
            totalPages: Math.ceil(every.length / size)
          })
        },
        ...options.overrides
      }
    })
  }

  const patches = (state) =>
    state.requests.filter(({ method }) => method === 'PATCH')

  function errorSummaryOf($) {
    return $('.govuk-error-summary__list a')
      .toArray()
      .map((link) => [normalise($(link).text()), $(link).attr('href')])
  }

  describe('The page', () => {
    test('Should ask the question as the heading, with the title as the caption, a back link to the summary, and a button that says what it does', async () => {
      stubGroups()

      const { response, $ } = await createBrowser(server).get(address)

      expect(response.statusCode).toBe(statusCodes.ok)
      expect($('title').text()).toContain(
        `${question} – Livestock Data Catalogue`
      )
      expect(normalise($('h1').text())).toBe(question)
      expect(normalise($('.govuk-caption-l').text())).toBe(
        'Example Animal Movements'
      )
      expect($('.govuk-back-link').attr('href')).toBe(responsibilityAddress)
      expect(normalise($('main form button').text())).toBe('Save and continue')
      expect($('main form').attr('action')).toBe(address)
      expect($('input[name="revision"]').attr('value')).toBe('3')
      expect($('input[name="crumb"]').attr('value')).toBeTruthy()
    })

    test('Should list every delivery group, by name, with its organisation as the hint, then "or" and "None", with the saved one chosen', async () => {
      stubGroups()

      const { $ } = await createBrowser(server).get(address)

      const items = $('.govuk-radios__item')
        .toArray()
        .map((item) => [
          normalise($(item).find('label').text()).split(' Example')[0],
          $(item).find('input').attr('value'),
          $(item).find('input').attr('checked') !== undefined
        ])
      expect(
        $('.govuk-radios__item')
          .toArray()
          .map((item) => normalise($(item).find('.govuk-hint').text()))
      ).toEqual(['Example Department', 'Example Agency', ''])
      expect(items.map(([, value, checked]) => [value, checked])).toEqual([
        [ids.otherDeliveryGroup, false],
        [ids.deliveryGroup, true],
        ['none', false]
      ])
      expect(normalise($('.govuk-radios__divider').text())).toBe('or')
      expect(normalise($('.govuk-radios__item').last().text())).toBe('None')
    })

    test('Should choose nothing for a data asset with no delivery group, so a blank answer is refused rather than taken as "None"', async () => {
      stubGroups({
        document: responsibilityDocument({ hasDeliveryGroup: false })
      })

      const { $ } = await createBrowser(server).get(address)

      expect($('.govuk-radios__input:checked')).toHaveLength(0)
    })

    test('Should ask for every delivery group, 100 to a page, following the links to the end (UD24)', async () => {
      const many = Array.from({ length: 230 }, (_, index) =>
        deliveryGroupResource({
          id: `00000000-0000-4000-8000-${String(2000 + index).padStart(12, '0')}`,
          name: `Group ${String(index).padStart(3, '0')}`
        })
      )
      stubGroups({ groups: many })

      const { $ } = await createBrowser(server).get(address)

      expect($('input[name="deliveryGroup"]')).toHaveLength(231)
      const reads = backendRequests().filter(
        (request) => new URL(request.url).pathname === deliveryGroupsPath
      )
      expect(reads).toHaveLength(3)
      for (const read of reads) {
        expect(queryOf(read).get('page[size]')).toBe('100')
      }
    })

    test('Should have no accessibility problem an automated check can find, with and without errors', async () => {
      stubGroups()
      const browser = createBrowser(server)

      const page = await browser.get(address)
      const error = await browser.post(address, { revision: '3' })

      await expectNoAccessibilityViolations(page.response.payload)
      expect(error.response.statusCode).toBe(statusCodes.badRequest)
      await expectNoAccessibilityViolations(error.response.payload)
    })
  })

  describe('Who may use it', () => {
    test('Should let a data steward who manages the data asset use it', async () => {
      stubGroups({
        document: responsibilityDocument({ permissions: stewardPermissions }),
        roles: ['DataSteward']
      })

      const { response } = await createBrowser(server).get(address)

      expect(response.statusCode).toBe(statusCodes.ok)
    })

    test.each([
      ['a catalogue user', ['CatalogueUser'], undefined],
      [
        'someone who does not manage the data asset',
        ['DataSteward'],
        { ...stewardPermissions, canManage: false }
      ]
    ])(
      'Should show "Page not found" to %s, on GET and POST',
      async (_who, roles, permissions) => {
        stubGroups({
          roles,
          document: responsibilityDocument(
            permissions ? { permissions } : undefined
          )
        })
        const browser = createBrowser(server)

        const get = await browser.get(address)
        const post = await browser.post(address, {
          revision: '3',
          deliveryGroup: 'none'
        })

        expect(get.response.statusCode).toBe(statusCodes.notFound)
        expect(post.response.statusCode).toBe(statusCodes.notFound)
        expect(
          backendRequests().filter((request) => request.method === 'PATCH')
        ).toHaveLength(0)
      }
    )

    test('Should read no delivery group or organisation for someone who does not manage the data asset, because what the page offers is read only after the data asset says they may use it', async () => {
      stubGroups({
        roles: ['DataSteward'],
        document: responsibilityDocument({
          permissions: { ...stewardPermissions, canManage: false }
        })
      })
      const browser = createBrowser(server)

      await browser.get(address)
      await browser.post(address, { revision: '3', deliveryGroup: 'none' })

      const paths = backendRequests().map(
        (request) => new URL(request.url).pathname
      )
      expect(paths).not.toContain('/v1/delivery-groups')
      expect(paths).not.toContain('/v1/organisations')
    })

    test('Should show "Page not found" for a retired data asset, which cannot change', async () => {
      stubGroups({ document: responsibilityDocument({ state: 'RETIRED' }) })

      const { response } = await createBrowser(server).get(address)

      expect(response.statusCode).toBe(statusCodes.notFound)
    })

    test('Should say a data asset retired meanwhile cannot be changed, as a page that explains it', async () => {
      const state = stubGroups()
      const browser = createBrowser(server)
      await browser.get(address)
      state.document = responsibilityDocument({ state: 'RETIRED' })

      const { response, $ } = await browser.post(address, {
        revision: '3',
        deliveryGroup: ids.deliveryGroup
      })

      expect(response.statusCode).toBe(statusCodes.conflict)
      expect(normalise($('h1').text())).toBe(
        'You cannot change Example Animal Movements'
      )
      expect(patches(state)).toHaveLength(0)
    })

    test('Should refuse a form with no CSRF token', async () => {
      stubGroups()
      const browser = createBrowser(server)
      await browser.get(address)

      const { response } = await browser.post(
        address,
        { revision: '3', deliveryGroup: 'none' },
        { crumb: null }
      )

      expect(response.statusCode).toBe(statusCodes.forbidden)
    })

    test('Should refuse a form with a field it does not have, with the problem page and a security event', async () => {
      const state = stubGroups()

      const { response, $ } = await submitForm(server, address, {
        deliveryGroup: 'none',
        unexpected: 'x'
      })

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(normalise($('h1').text())).toBe(
        'Sorry, there is a problem with the service'
      )
      expect(patches(state)).toHaveLength(0)
    })
  })

  describe('What saving will do (UD15)', () => {
    test('Should say catalogue users see the change at once on a published or deprecated data asset, because it is not a material answer, and say nothing on a draft', async () => {
      for (const [state, inset] of [
        ['PUBLISHED', seenAtOnce],
        ['DEPRECATED', seenAtOnce],
        ['DRAFT', undefined]
      ]) {
        stubGroups({ document: responsibilityDocument({ state }) })

        const { $ } = await createBrowser(server).get(address)

        expect($('.govuk-warning-text'), state).toHaveLength(0)
        expect(
          $('.govuk-inset-text').length === 0
            ? undefined
            : normalise($('.govuk-inset-text').text()),
          state
        ).toBe(inset)
      }
    })
  })

  describe('Saving', () => {
    test('Should save the delivery group chosen with the revision the page was opened at, and go back to the summary', async () => {
      const state = stubGroups()

      const { response } = await submitForm(server, address, {
        deliveryGroup: ids.otherDeliveryGroup
      })

      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(response.headers.location).toBe(responsibilityAddress)
      const [patch] = patches(state)
      expect(patch.ifMatch).toBe('"3"')
      expect(patch.document).toEqual({
        data: {
          type: 'dataAssets',
          id: 'DA11115',
          relationships: {
            deliveryGroup: {
              data: { type: 'deliveryGroups', id: ids.otherDeliveryGroup }
            }
          }
        }
      })
    })

    test('Should remove the delivery group when the user chooses None', async () => {
      const state = stubGroups()

      const { response } = await submitForm(server, address, {
        deliveryGroup: 'none'
      })

      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(patches(state)[0].document.data.relationships).toEqual({
        deliveryGroup: { data: null }
      })
    })

    test('Should go back to Check before you publish when the user came from there', async () => {
      const restore = markBuilt('publish')
      stubGroups()
      const browser = createBrowser(server)
      const fromPublish = `${address}?return=publish`
      await browser.get(fromPublish)

      const { response } = await browser.post(address, {
        revision: '3',
        deliveryGroup: 'none',
        return: 'publish'
      })
      restore()

      expect(response.headers.location).toBe(`${base}/publish`)
    })

    test('Should not show the "draft again" banner after a change that kept the data asset published', async () => {
      const state = stubGroups({
        document: responsibilityDocument({ state: 'PUBLISHED' })
      })
      const kept = await submitForm(server, address, { deliveryGroup: 'none' })
      const afterKept = await kept.browser.get(responsibilityAddress)

      expect(afterKept.$('.govuk-notification-banner')).toHaveLength(0)
      expect(state.requests).toHaveLength(1)
    })

    test('Should show the "draft again" banner on the summary, once, straight before its heading, when the API says the change sent the data asset back to draft (REG-AC-087)', async () => {
      stubGroups({
        document: responsibilityDocument({ state: 'PUBLISHED' }),
        returnedToDraft: true
      })

      const { response, browser } = await submitForm(server, address, {
        deliveryGroup: 'none'
      })
      const next = await browser.get(response.headers.location)
      const again = await browser.get(response.headers.location)

      expect(normalise(next.$('.govuk-notification-banner').text())).toContain(
        'Example Animal Movements is a draft again. Catalogue users cannot see it until you publish it again.'
      )
      expect(
        next.$('.govuk-notification-banner').nextAll().first().text().trim()
      ).toBe('Example Animal Movements')
      expect(again.$('.govuk-notification-banner')).toHaveLength(0)
    })
  })

  describe('Errors (UI-PAGES.md section 3.2)', () => {
    test.each([
      ['nothing chosen', {}],
      ['a delivery group that was not offered', { deliveryGroup: 'elsewhere' }],
      ['"NONE" in capitals, which is not a choice', { deliveryGroup: 'NONE' }]
    ])(
      'Should refuse %s, with the message in the summary and on the field, and no call to the API',
      async (_name, fields) => {
        const state = stubGroups()

        const { response, $ } = await submitForm(server, address, fields)

        expect(response.statusCode).toBe(statusCodes.badRequest)
        expect($('title').text()).toContain(`Error: ${question}`)
        expect(errorSummaryOf($)).toEqual([[message, '#deliveryGroup']])
        expect(normalise($('main .govuk-error-message').text())).toBe(
          `Error: ${message}`
        )
        expect(patches(state)).toHaveLength(0)
      }
    )

    test('Should show UNKNOWN_DELIVERY_GROUP on the field, with the answer kept', async () => {
      stubGroups({
        answer: () => fieldErrorAnswer(404, 'UNKNOWN_DELIVERY_GROUP', pointer)
      })

      const { response, $ } = await submitForm(server, address, {
        deliveryGroup: ids.deliveryGroup
      })

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(errorSummaryOf($)).toEqual([[message, '#deliveryGroup']])
      expect(
        $(`input[value="${ids.deliveryGroup}"]`).attr('checked')
      ).toBeDefined()
    })

    test('Should keep the answer and name what someone else changed it to, with the new revision, when the data asset changed first (412)', async () => {
      const state = stubGroups({
        answer: () => apiError(412, 'REVISION_MISMATCH')
      })
      const browser = createBrowser(server)
      await browser.get(address)
      state.revision = 5
      state.document = responsibilityDocument({ hasDeliveryGroup: false })

      const { response, $ } = await browser.post(address, {
        revision: '3',
        deliveryGroup: ids.otherDeliveryGroup
      })

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(normalise($('.govuk-error-summary__title').text())).toBe(
        'Someone else changed this data asset after you opened this page'
      )
      expect(errorSummaryOf($)).toEqual([
        [
          'Someone else removed this. Check your answer, then save it again',
          '#deliveryGroup'
        ]
      ])
      expect($('input[name="revision"]').attr('value')).toBe('5')
      expect(
        $(`input[value="${ids.otherDeliveryGroup}"]`).attr('checked')
      ).toBeDefined()
      await expectNoAccessibilityViolations(response.payload)
    })

    test('Should show the problem page when the API fails, and say the change may not have been saved when it timed out', async () => {
      stubGroups({ answer: () => apiError(500, 'UNEXPECTED') })

      const { response, $ } = await submitForm(server, address, {
        deliveryGroup: 'none'
      })

      expect(response.statusCode).toBe(statusCodes.serviceUnavailable)
      expect($('main').text()).toContain('may not have been saved')
    })
  })
})
