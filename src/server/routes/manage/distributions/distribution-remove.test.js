import { statusCodes } from '#/server/common/constants/status-codes.js'
import { clearReferenceDataCache } from '#/server/common/helpers/catalogue-api/reference-data.js'
import { createServer } from '#/server/server.js'
import { captureLogs, normalise } from '#/test-helpers/admin.js'
import { expectNoAccessibilityViolations } from '#/test-helpers/axe.js'
import { createBrowser } from '#/test-helpers/browser.js'
import { apiError } from '#/test-helpers/catalogue-stubs.js'
import {
  distribution,
  distributionsAddress,
  distributionsDocument,
  ids,
  relationshipsOf,
  stubDistributionApi,
  submitForm
} from '#/test-helpers/distributions.js'

/**
 * Removing a distribution (UI-PAGES.md section 5.7, journeys 2 and 3 criterion
 * 22, S18 and Q27): it asks first, "Yes" removes it and says what that did to a
 * published data asset, and a deprecated data asset can't lose its only one.
 */

const apiAddress = `${distributionsAddress}/${ids.api}`
const address = `${apiAddress}/remove`
const takesItOut =
  'Saving a change will take this data asset out of the catalogue until you publish it again.'
const draftAgain =
  'Example Animal Movements is a draft again. Catalogue users cannot see it until you publish it again.'

describe('Remove a distribution (UI-PAGES.md section 5.7)', () => {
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

  const changes = (state) =>
    state.requests.filter(({ method }) => method !== 'GET')

  describe('The page', () => {
    test('Should ask "Are you sure you want to remove [name]?" with inline Yes and No, neither chosen, and a button that names the action', async () => {
      stubDistributionApi()

      const { $ } = await createBrowser(server).get(address)

      expect(normalise($('legend h1').text())).toBe(
        'Are you sure you want to remove Example Movements API?'
      )
      expect($('.govuk-radios--inline')).toHaveLength(1)
      expect(
        $('.govuk-radios__item label')
          .toArray()
          .map((label) => normalise($(label).text()))
      ).toEqual(['Yes', 'No'])
      expect($('.govuk-radios__input:checked')).toHaveLength(0)
      expect(normalise($('main form button').text())).toBe(
        'Remove distribution'
      )
      expect($('.govuk-back-link').attr('href')).toBe(distributionsAddress)
    })

    test('Should warn on a published data asset that the change takes it out of the catalogue', async () => {
      stubDistributionApi({
        document: distributionsDocument({ state: 'PUBLISHED' })
      })

      const { $ } = await createBrowser(server).get(address)

      expect(normalise($('.govuk-warning-text').text())).toBe(
        `! Warning ${takesItOut}`
      )
    })
  })

  describe('Removing it', () => {
    test('Should remove it with the revision the page was opened at, sending no document, and go back to the summary', async () => {
      const state = stubDistributionApi()

      const { response } = await submitForm(server, address, { confirm: 'yes' })

      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(response.headers.location).toBe(distributionsAddress)
      expect(changes(state)).toEqual([
        {
          method: 'DELETE',
          path: `/v1/data-assets/DA11115/distributions/${ids.api}`,
          ifMatch: '"3"',
          document: undefined
        }
      ])
    })

    test('Should show the summary without it, with the "draft again" banner once, straight after a published data asset is removed from', async () => {
      const state = stubDistributionApi({
        document: distributionsDocument({ state: 'PUBLISHED' }),
        returnedToDraft: true
      })
      const { response, browser } = await submitForm(server, address, {
        confirm: 'yes'
      })
      state.document = distributionsDocument({
        state: 'DRAFT',
        distributions: [
          distribution({
            id: ids.stream,
            attributes: { name: 'Example Movements Events' },
            relationships: relationshipsOf({ type: 'EVENT_STREAM' })
          })
        ]
      })

      const next = await browser.get(response.headers.location)
      const again = await browser.get(response.headers.location)

      expect(
        normalise(next.$('.govuk-notification-banner__content').text())
      ).toBe(draftAgain)
      expect(next.$('.govuk-summary-card')).toHaveLength(1)
      expect(normalise(next.$('.govuk-summary-card__title').text())).toBe(
        'Example Movements Events'
      )
      expect(again.$('.govuk-notification-banner')).toHaveLength(0)
    })

    test('Should log that it was removed, with identifiers only', async () => {
      stubDistributionApi()
      logs.clear()

      await submitForm(server, address, { confirm: 'yes' })

      const saved = logs.entries.filter(
        ({ args }) => args[0]?.event?.type?.[0] === 'change'
      )
      expect(saved).toHaveLength(1)
      expect(saved[0].args[0].event.action).toBe('distribution-removed')
      expect(saved[0].args[0].record).toEqual({
        type: 'distributions',
        id: ids.api,
        dataAsset: 'DA11115'
      })
      expect(JSON.stringify(saved[0].args)).not.toContain('Example')
    })

    test('Should let a deprecated data asset with more than 1 distribution lose one', async () => {
      const state = stubDistributionApi({
        document: distributionsDocument({ state: 'DEPRECATED' })
      })

      const { response } = await submitForm(server, address, { confirm: 'yes' })

      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(changes(state)).toHaveLength(1)
    })
  })

  describe('Not removing it', () => {
    test('Should send nothing to the API and go back to the summary when the answer is "No", with no banner', async () => {
      const state = stubDistributionApi()

      const { response, browser } = await submitForm(server, address, {
        confirm: 'no'
      })
      const next = await browser.get(response.headers.location)

      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(response.headers.location).toBe(distributionsAddress)
      expect(changes(state)).toHaveLength(0)
      expect(next.$('.govuk-notification-banner')).toHaveLength(0)
    })

    test('Should ask again, with the message that says to select yes, when nothing is chosen', async () => {
      const state = stubDistributionApi()

      const { response, $ } = await submitForm(server, address, {})

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(normalise($('.govuk-error-summary__list a').text())).toBe(
        'Select yes if you want to remove Example Movements API'
      )
      expect($('.govuk-error-summary__list a').attr('href')).toBe('#confirm')
      expect(changes(state)).toHaveLength(0)
    })

    test.each(['maybe', 'YES', 'true'])(
      'Should refuse %j as an answer, as nothing chosen',
      async (answer) => {
        const state = stubDistributionApi()

        const { response } = await submitForm(server, address, {
          confirm: answer
        })

        expect(response.statusCode).toBe(statusCodes.badRequest)
        expect(changes(state)).toHaveLength(0)
      }
    )
  })

  describe('What the API refuses', () => {
    test('Should show the page "You cannot remove [name]" when a deprecated data asset would lose its only distribution, with a link back', async () => {
      stubDistributionApi({
        document: distributionsDocument({
          state: 'DEPRECATED',
          distributions: [
            distribution({
              id: ids.api,
              attributes: { name: 'Example Movements API' },
              relationships: relationshipsOf()
            })
          ]
        }),
        answer: () => apiError(409, 'DEPRECATED_MUST_STAY_COMPLETE')
      })

      const { response, $ } = await submitForm(server, address, {
        confirm: 'yes'
      })

      expect(response.statusCode).toBe(statusCodes.conflict)
      expect(normalise($('h1').text())).toBe(
        'You cannot remove Example Movements API'
      )
      expect(normalise($('main p.govuk-body').first().text())).toBe(
        'Catalogue users can still see this data asset, so it must have at least 1 distribution.'
      )
      expect(
        $('main a:contains("Return to the distributions")').attr('href')
      ).toBe(distributionsAddress)
      expect($('.govuk-error-summary')).toHaveLength(0)
      await expectNoAccessibilityViolations(response.payload)
    })

    test('Should show "Page not found" when someone else removed it first', async () => {
      stubDistributionApi({ answer: () => apiError(404, 'NOT_FOUND') })

      const { response } = await submitForm(server, address, { confirm: 'yes' })

      expect(response.statusCode).toBe(statusCodes.notFound)
    })

    test('Should say someone else changed the data asset, keeping the answer, when the revision is out of date (412)', async () => {
      const state = stubDistributionApi({
        answer: () => apiError(412, 'REVISION_MISMATCH')
      })
      const browser = createBrowser(server)
      await browser.get(address)
      state.revision = 5

      const { response, $ } = await browser.post(address, {
        revision: '3',
        confirm: 'yes'
      })

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(normalise($('.govuk-error-summary__title').text())).toBe(
        'Someone else changed this data asset after you opened this page'
      )
      expect($('input[name="revision"]').attr('value')).toBe('5')
      expect($('input[name="confirm"][value="yes"]').attr('checked')).toBe(
        'checked'
      )
    })
  })
})
