import { statusCodes } from '#/server/common/constants/status-codes.js'
import { clearReferenceDataCache } from '#/server/common/helpers/catalogue-api/reference-data.js'
import { createServer } from '#/server/server.js'
import { captureLogs, normalise } from '#/test-helpers/admin.js'
import { expectNoAccessibilityViolations } from '#/test-helpers/axe.js'
import { createBrowser } from '#/test-helpers/browser.js'
import { backendRequests } from '#/test-helpers/catalogue-api.js'
import { apiError } from '#/test-helpers/catalogue-stubs.js'
import { fieldErrorAnswer } from '#/test-helpers/records.js'
import {
  ids,
  relatedAddress,
  relatedDocument,
  relationshipResource,
  relationshipsPath,
  stubRelatedApi,
  submitForm,
  targetResource
} from '#/test-helpers/related-resources.js'

/**
 * Removing a related resource (UI-PAGES.md section 5.9, S16, journeys 2 and 3
 * criterion 15, and the design review's decision that the button names the
 * action): it asks first, "Yes" removes it, "No" leaves everything as it is, and
 * a related data asset the user cannot see is named by its identifier.
 */

const removeAddress = (id) => `${relatedAddress}/${id}/remove`
const address = removeAddress(ids.derived)
const message = 'Select yes if you want to remove it'
const seenAtOnce =
  'Catalogue users will see this change as soon as you save it.'
const draftAgain =
  'Example Animal Movements is a draft again. Catalogue users cannot see it until you publish it again.'

describe('Remove a related resource (UI-PAGES.md section 5.9)', () => {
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

  function questionOf($) {
    return normalise($('legend h1').text())
  }

  describe('The page', () => {
    test('Should ask "Are you sure you want to remove [target] from the related resources?" with inline Yes and No, neither chosen, and a button that names the action', async () => {
      stubRelatedApi()

      const { response, $ } = await createBrowser(server).get(address)

      expect(response.statusCode).toBe(statusCodes.ok)
      expect(questionOf($)).toBe(
        'Are you sure you want to remove Example Source Data (DA11112) from the related resources?'
      )
      expect($('title').text()).toContain(
        'Are you sure you want to remove Example Source Data (DA11112) from the related resources? – Livestock Data Catalogue'
      )
      expect($('.govuk-radios--inline')).toHaveLength(1)
      expect(
        $('.govuk-radios__item label')
          .toArray()
          .map((label) => normalise($(label).text()))
      ).toEqual(['Yes', 'No'])
      expect($('.govuk-radios__input:checked')).toHaveLength(0)
      expect(normalise($('main form button').text())).toBe(
        'Remove related resource'
      )
      expect($('.govuk-back-link').attr('href')).toBe(relatedAddress)
      await expectNoAccessibilityViolations(response.payload)
    })

    test('Should break a long word in the question, which names the related resource', async () => {
      stubRelatedApi()

      const { $ } = await createBrowser(server).get(address)

      expect($('legend').hasClass('app-break-anywhere')).toBe(true)
    })

    test.each([
      ['a data asset the user cannot see', ids.unseen, 'DA11115'],
      [
        'an address outside the catalogue',
        ids.external,
        'https://www.example.gov.uk/guidance'
      ],
      [
        'an http address, which is only text',
        ids.insecure,
        'http://www.example.gov.uk/plain'
      ]
    ])('Should name %s as the API gives it', async (_name, id, name) => {
      stubRelatedApi()

      const { response, $ } = await createBrowser(server).get(removeAddress(id))

      expect(questionOf($)).toBe(
        `Are you sure you want to remove ${name} from the related resources?`
      )
      await expectNoAccessibilityViolations(response.payload)
    })

    test('Should show text from the API as text, never as markup', async () => {
      stubRelatedApi({
        document: relatedDocument({
          relationships: [
            relationshipResource({ id: ids.derived, target: 'DA11112' })
          ],
          targets: [targetResource('DA11112', '<script>alert(1)</script>')]
        })
      })

      const { $ } = await createBrowser(server).get(address)

      expect($('main script')).toHaveLength(0)
      expect(questionOf($)).toContain('<script>alert(1)</script> (DA11112)')
    })

    test('Should say on a published or deprecated data asset that a change is seen at once, and not warn, because removing one is not a material change', async () => {
      for (const state of ['PUBLISHED', 'DEPRECATED']) {
        stubRelatedApi({ document: relatedDocument({ state }) })

        const { $ } = await createBrowser(server).get(address)

        expect(normalise($('.govuk-inset-text').text()), state).toBe(seenAtOnce)
        expect($('.govuk-warning-text'), state).toHaveLength(0)
      }
    })

    test('Should say nothing about saving on a draft', async () => {
      stubRelatedApi()

      const { $ } = await createBrowser(server).get(address)

      expect($('.govuk-inset-text, .govuk-warning-text')).toHaveLength(0)
    })

    test('Should show "Page not found" for a retired data asset, which cannot change', async () => {
      stubRelatedApi({ document: relatedDocument({ state: 'RETIRED' }) })

      const { response } = await createBrowser(server).get(address)

      expect(response.statusCode).toBe(statusCodes.notFound)
    })

    test('Should show "Page not found", and log a security event with no ID, for a related resource that is not in the data asset', async () => {
      stubRelatedApi()

      const { response } = await createBrowser(server).get(
        removeAddress(ids.missing)
      )

      expect(response.statusCode).toBe(statusCodes.notFound)
      const events = logs.entries.filter(({ args }) =>
        JSON.stringify(args).includes('manage-page-refused')
      )
      expect(events).toHaveLength(1)
      expect(JSON.stringify(events[0].args)).not.toContain(ids.missing)
    })

    test('Should show "Page not found" for an ID that is not a UUID, with no call to the API', async () => {
      stubRelatedApi()

      const { response } = await createBrowser(server).get(
        removeAddress('not-a-uuid')
      )

      expect(response.statusCode).toBe(statusCodes.notFound)
      expect(
        backendRequests().filter(
          (request) => new URL(request.url).pathname !== '/v1/me'
        )
      ).toHaveLength(0)
    })

    test('Should show "Page not found" to a user who does not manage the data asset', async () => {
      const document = relatedDocument()
      document.data.meta.permissions.canManage = false
      stubRelatedApi({ document })

      const { response } = await createBrowser(server).get(address)

      expect(response.statusCode).toBe(statusCodes.notFound)
    })
  })

  describe('Removing it', () => {
    test('Should remove it with the revision the page was opened at, sending no document, and go back to the summary', async () => {
      const state = stubRelatedApi()

      const { response } = await submitForm(server, address, { confirm: 'yes' })

      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(response.headers.location).toBe(relatedAddress)
      expect(changes(state)).toEqual([
        {
          method: 'DELETE',
          path: `${relationshipsPath}/${ids.derived}`,
          ifMatch: '"3"',
          document: undefined
        }
      ])
    })

    test('Should remove a related data asset the user cannot see, which is named by its identifier', async () => {
      const state = stubRelatedApi()

      await submitForm(server, removeAddress(ids.unseen), { confirm: 'yes' })

      expect(changes(state)[0].path).toBe(`${relationshipsPath}/${ids.unseen}`)
    })

    test('Should leave everything as it is, and go back to the summary, when the answer is No', async () => {
      const state = stubRelatedApi()

      const { response } = await submitForm(server, address, { confirm: 'no' })

      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(response.headers.location).toBe(relatedAddress)
      expect(changes(state)).toHaveLength(0)
    })

    test('Should show the summary without it, with the "draft again" banner once, if the API says the data asset went back to Draft', async () => {
      const state = stubRelatedApi({
        document: relatedDocument({ state: 'PUBLISHED' }),
        returnedToDraft: true
      })
      const { response, browser } = await submitForm(server, address, {
        confirm: 'yes'
      })
      state.document = relatedDocument({
        state: 'DRAFT',
        relationships: [
          relationshipResource({
            id: ids.external,
            target: 'https://www.example.gov.uk/guidance'
          })
        ]
      })

      const next = await browser.get(response.headers.location)
      const again = await browser.get(response.headers.location)

      expect(
        normalise(next.$('.govuk-notification-banner__content').text())
      ).toBe(draftAgain)
      expect(next.$('.govuk-summary-list__row')).toHaveLength(1)
      expect(again.$('.govuk-notification-banner')).toHaveLength(0)
    })

    test('Should log that it was removed, with identifiers only', async () => {
      stubRelatedApi()
      logs.clear()

      await submitForm(server, address, { confirm: 'yes' })

      const saved = logs.entries.find(({ args }) =>
        JSON.stringify(args).includes('related-resource-removed')
      )
      expect(saved.args[0].record).toEqual({
        type: 'dataAssetRelationships',
        id: ids.derived,
        dataAsset: 'DA11115'
      })
      expect(logs.text()).not.toContain('Example Source Data')
    })

    test.each([
      ['nothing chosen', {}],
      ['an answer that is neither yes nor no', { confirm: 'maybe' }]
    ])(
      'Should ask for an answer when %s, naming the question, and send nothing',
      async (_name, fields) => {
        const state = stubRelatedApi()

        const { response, $ } = await submitForm(server, address, fields)

        expect(response.statusCode).toBe(statusCodes.badRequest)
        expect($('title').text()).toContain('Error: ')
        expect(
          $('.govuk-error-summary__list a')
            .toArray()
            .map((link) => [normalise($(link).text()), $(link).attr('href')])
        ).toEqual([[message, '#confirm']])
        expect(changes(state)).toHaveLength(0)
        await expectNoAccessibilityViolations(response.payload)
      }
    )

    test('Should refuse a form with an answer typed twice, as a form that was changed', async () => {
      const state = stubRelatedApi()

      const { response } = await submitForm(server, address, {
        confirm: ['yes', 'no']
      })

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(changes(state)).toHaveLength(0)
    })

    test('Should show the page again, naming the change, when someone else changed the data asset first (412)', async () => {
      const state = stubRelatedApi({
        answer: () => apiError(412, 'REVISION_MISMATCH')
      })
      const browser = createBrowser(server)
      await browser.get(address)
      state.revision = 8

      const { response, $ } = await browser.post(address, {
        revision: '3',
        confirm: 'yes'
      })

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(normalise($('.govuk-error-summary__title').text())).toBe(
        'Someone else changed this data asset after you opened this page'
      )
      expect($('input[name="revision"]').attr('value')).toBe('8')
      expect($('.govuk-radios__input:checked').val()).toBe('yes')
      await expectNoAccessibilityViolations(response.payload)
    })

    test('Should show "Page not found" when someone else removed it first, because there is nothing to remove', async () => {
      const state = stubRelatedApi({
        answer: () => apiError(412, 'REVISION_MISMATCH')
      })
      const browser = createBrowser(server)
      await browser.get(address)
      state.document = relatedDocument({ relationships: [] })

      const { response } = await browser.post(address, {
        revision: '3',
        confirm: 'yes'
      })

      expect(response.statusCode).toBe(statusCodes.notFound)
    })

    test('Should show the refusal page when the data asset was retired after the user opened the page', async () => {
      stubRelatedApi({
        answer: () => fieldErrorAnswer(409, 'RETIRED_IS_READ_ONLY')
      })

      const { response, $ } = await submitForm(server, address, {
        confirm: 'yes'
      })

      expect(response.statusCode).toBe(statusCodes.conflict)
      expect(normalise($('h1').text())).toBe(
        'You cannot change Example Animal Movements'
      )
    })

    test('Should show "Page not found" when it was removed meanwhile and the API says so', async () => {
      stubRelatedApi({ answer: () => apiError(404, 'NOT_FOUND') })

      const { response } = await submitForm(server, address, { confirm: 'yes' })

      expect(response.statusCode).toBe(statusCodes.notFound)
    })

    test('Should show the problem page, with nothing from the backend, when the backend fails', async () => {
      stubRelatedApi({ answer: () => apiError(500, 'UNEXPECTED') })

      const { response, $ } = await submitForm(server, address, {
        confirm: 'yes'
      })

      expect(response.statusCode).toBe(statusCodes.serviceUnavailable)
      expect(normalise($('h1').text())).toBe(
        'Sorry, there is a problem with the service'
      )
    })

    test('Should refuse a POST with no CSRF token, and send nothing', async () => {
      const state = stubRelatedApi()
      const browser = createBrowser(server)
      await browser.get(address)

      const { response } = await browser.post(
        address,
        { revision: '3', confirm: 'yes' },
        { crumb: null }
      )

      expect(response.statusCode).toBe(statusCodes.forbidden)
      expect(changes(state)).toHaveLength(0)
    })
  })
})
