import { statusCodes } from '#/server/common/constants/status-codes.js'
import { clearRecordNamesCache } from '#/server/common/helpers/catalogue-api/record-names.js'
import { clearReferenceDataCache } from '#/server/common/helpers/catalogue-api/reference-data.js'
import { createServer } from '#/server/server.js'
import { captureLogs, normalise } from '#/test-helpers/admin.js'
import { expectNoAccessibilityViolations } from '#/test-helpers/axe.js'
import { createBrowser } from '#/test-helpers/browser.js'
import { backendRequests } from '#/test-helpers/catalogue-api.js'
import { apiError } from '#/test-helpers/catalogue-stubs.js'
import { markBuilt } from '#/test-helpers/manage-data-asset.js'
import { fieldErrorAnswer } from '#/test-helpers/records.js'
import {
  addAddress,
  base,
  chooseAddress,
  ids,
  informationAssetAddress,
  informationAssetDocument,
  informationAssetResource,
  informationAssetsPath,
  stubInformationAssetApi,
  submitForm
} from '#/test-helpers/information-assets.js'

/**
 * Choosing or adding the information asset that gives a data asset its
 * security classification and retention period (UI-PAGES.md section 5.8, S25,
 * journeys 2 and 3 criteria 8, 15 and 16).
 */

const question = 'Which information asset governs this data asset?'
const chooseMessage =
  'Select the information asset that governs this data asset'
const takesItOut =
  'Saving a change will take this data asset out of the catalogue until you publish it again.'
const seenAtOnce =
  'Catalogue users will see this change as soon as you save it.'
const draftAgain =
  'Example Animal Movements is a draft again. Catalogue users cannot see it until you publish it again.'
const classificationMessage = 'Select the security classification'
const memberPointer = '/data/relationships/informationAsset'

describe('The information asset pages (UI-PAGES.md section 5.8, S25)', () => {
  let server
  let logs
  let restore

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
    restore = () => {}
  })

  afterEach(() => {
    restore()
  })

  const changes = (state) => state.requests
  const calls = () =>
    backendRequests().map(
      (request) => `${request.method} ${new URL(request.url).pathname}`
    )

  function summaryOf($) {
    return $('.govuk-error-summary__list a')
      .toArray()
      .map((link) => [normalise($(link).text()), $(link).attr('href')])
  }

  const radiosOf = ($) =>
    $('.govuk-radios__item')
      .toArray()
      .map((item) => [
        normalise($(item).find('label').text()),
        normalise($(item).find('.govuk-hint').text()),
        $(item).find('input').attr('value')
      ])

  function rowsOf($) {
    return $('main .govuk-summary-list__row')
      .toArray()
      .map((row) => {
        const action = $(row).find('.govuk-summary-list__actions a')
        return [
          normalise($(row).children('.govuk-summary-list__key').text()),
          normalise($(row).children('.govuk-summary-list__value').text()),
          action.attr('href') ?? null,
          normalise(action.find('.govuk-visually-hidden').text()) || null
        ]
      })
  }

  describe('The summary', () => {
    test('Should show the information asset, with the security classification and the retention period it gives, and a Change link to choose another', async () => {
      stubInformationAssetApi()

      const { response, $ } = await createBrowser(server).get(
        informationAssetAddress
      )

      expect(response.statusCode).toBe(statusCodes.ok)
      expect($('title').text()).toContain(
        'Information asset: Example Animal Movements – Livestock Data Catalogue'
      )
      expect(normalise($('h1').text())).toBe('Information asset')
      expect(rowsOf($)).toEqual([
        [
          'Information asset',
          'Example Information Asset',
          chooseAddress,
          'information asset'
        ],
        ['Security classification', 'OFFICIAL', null, null],
        [
          'Retention period',
          'Kept for 7 years after the last change',
          null,
          null
        ]
      ])
      expect($('.govuk-back-link').attr('href')).toBe(base)
      await expectNoAccessibilityViolations(response.payload)
    })

    test('Should show a link to choose one, and no Change link, when the data asset has none yet', async () => {
      stubInformationAssetApi({
        document: informationAssetDocument({ hasNone: true })
      })

      const { response, $ } = await createBrowser(server).get(
        informationAssetAddress
      )

      const [first, ...rest] = $('main .govuk-summary-list__row').toArray()
      const link = $(first).find('.govuk-summary-list__value a')
      expect(normalise(link.text())).toBe(chooseMessage)
      expect(link.attr('href')).toBe(chooseAddress)
      expect($(first).find('.govuk-summary-list__actions a')).toHaveLength(0)
      expect(rest.map((row) => normalise($(row).find('dd').text()))).toEqual([
        'Not provided',
        'Not provided'
      ])
      await expectNoAccessibilityViolations(response.payload)
    })

    test('Should name a classification the list does not have, never show its code', async () => {
      const document = informationAssetDocument()
      const record = document.included.find(
        ({ type }) => type === 'informationAssets'
      )
      record.relationships.securityClassification.data.id = 'TOP_SECRET'
      stubInformationAssetApi({ document })

      const { $ } = await createBrowser(server).get(informationAssetAddress)

      expect(rowsOf($)[1][1]).toBe('Name not available')
    })

    test('Should warn on a published data asset that a change takes it out of the catalogue, and say nothing on a draft', async () => {
      stubInformationAssetApi({
        document: informationAssetDocument({ state: 'PUBLISHED' })
      })
      const published = await createBrowser(server).get(informationAssetAddress)
      stubInformationAssetApi()
      const draft = await createBrowser(server).get(informationAssetAddress)

      expect(normalise(published.$('.govuk-warning-text').text())).toBe(
        `! Warning ${takesItOut}`
      )
      expect(draft.$('.govuk-warning-text')).toHaveLength(0)
    })

    test('Should have no Change link and no warning on a retired data asset, which cannot change', async () => {
      stubInformationAssetApi({
        document: informationAssetDocument({ state: 'RETIRED' })
      })

      const { $ } = await createBrowser(server).get(informationAssetAddress)

      expect(rowsOf($)[0][2]).toBeNull()
      expect($('.govuk-warning-text')).toHaveLength(0)
    })

    test('Should show the "draft again" banner once, on the page a save leaves the user on', async () => {
      stubInformationAssetApi({
        document: informationAssetDocument({ state: 'PUBLISHED' }),
        returnedToDraft: true
      })
      const browser = createBrowser(server)
      await browser.get(chooseAddress)
      await browser.post(chooseAddress, {
        revision: '3',
        informationAsset: ids.other
      })

      const next = await browser.get(informationAssetAddress)
      const again = await browser.get(informationAssetAddress)

      expect(
        normalise(next.$('.govuk-notification-banner__content').text())
      ).toBe(draftAgain)
      expect(again.$('.govuk-notification-banner')).toHaveLength(0)
    })

    test('Should show text from the API as text, never as markup', async () => {
      const document = informationAssetDocument()
      document.included.find(
        ({ type }) => type === 'informationAssets'
      ).attributes.name = '<script>alert(1)</script>'
      stubInformationAssetApi({ document })

      const { $ } = await createBrowser(server).get(informationAssetAddress)

      expect($('main script')).toHaveLength(0)
      expect(rowsOf($)[0][1]).toBe('<script>alert(1)</script>')
    })
  })

  describe('Choosing the information asset', () => {
    test('Should ask the question as the heading, with each information asset a radio that says its classification and retention period, then "or" and "Add a new information asset", and the current one chosen', async () => {
      stubInformationAssetApi()

      const { response, $ } = await createBrowser(server).get(chooseAddress)

      expect(response.statusCode).toBe(statusCodes.ok)
      expect($('title').text()).toContain(
        `${question} – Livestock Data Catalogue`
      )
      expect(normalise($('legend h1').text())).toBe(question)
      expect(normalise($('.govuk-caption-l').text())).toBe(
        'Example Animal Movements'
      )
      expect(normalise($('#informationAsset-hint').text())).toBe(
        'It gives the data asset its security classification and retention period'
      )
      expect(
        $('.govuk-radios__item')
          .toArray()
          .map((item) => [
            normalise($(item).find('label').text()),
            normalise($(item).find('.govuk-hint').text())
          ])
      ).toEqual([
        ['Another Information Asset', 'OFFICIAL-SENSITIVE, kept for 2 years'],
        [
          'Example Information Asset',
          'OFFICIAL, kept for 7 years after the last change'
        ],
        ['Add a new information asset', '']
      ])
      expect(normalise($('.govuk-radios__divider').text())).toBe('or')
      expect($('.govuk-radios__input:checked').val()).toBe(ids.example)
      expect(normalise($('main form button').text())).toBe('Save and continue')
      expect($('.govuk-back-link').attr('href')).toBe(informationAssetAddress)
      await expectNoAccessibilityViolations(response.payload)
    })

    test('Should offer every information asset, however many pages the API has (UD24)', async () => {
      const assets = Array.from({ length: 150 }, (_unused, index) =>
        informationAssetResource({
          id: `00000000-0000-4000-8000-${String(1000 + index).padStart(12, '0')}`,
          name: `Example Information Asset ${String(index).padStart(3, '0')}`
        })
      )
      stubInformationAssetApi({ assets })

      const { $ } = await createBrowser(server).get(chooseAddress)

      expect($('.govuk-radios__input')).toHaveLength(151)
    })

    test('Should choose nothing, and still offer to add one, when the data asset has none', async () => {
      stubInformationAssetApi({
        document: informationAssetDocument({ hasNone: true })
      })

      const { $ } = await createBrowser(server).get(chooseAddress)

      expect($('.govuk-radios__input:checked')).toHaveLength(0)
    })

    test('Should warn on a published data asset, and say changes are seen at once on a deprecated one', async () => {
      stubInformationAssetApi({
        document: informationAssetDocument({ state: 'PUBLISHED' })
      })
      const published = await createBrowser(server).get(chooseAddress)
      stubInformationAssetApi({
        document: informationAssetDocument({ state: 'DEPRECATED' })
      })
      const deprecated = await createBrowser(server).get(chooseAddress)

      expect(normalise(published.$('.govuk-warning-text').text())).toBe(
        `! Warning ${takesItOut}`
      )
      expect(normalise(deprecated.$('.govuk-inset-text').text())).toBe(
        seenAtOnce
      )
      await expectNoAccessibilityViolations(published.response.payload)
    })

    test('Should show "Page not found" for a retired data asset, which cannot change', async () => {
      stubInformationAssetApi({
        document: informationAssetDocument({ state: 'RETIRED' })
      })

      const { response, $ } = await createBrowser(server).get(chooseAddress)

      expect(response.statusCode).toBe(statusCodes.notFound)
      expect(normalise($('h1').text())).toBe('Page not found')
    })

    test('Should save the choice with the revision the page was opened at, sending only the link, and go back to the summary', async () => {
      const state = stubInformationAssetApi()

      const { response } = await submitForm(server, chooseAddress, {
        informationAsset: ids.other
      })

      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(response.headers.location).toBe(informationAssetAddress)
      expect(changes(state)).toEqual([
        {
          method: 'PATCH',
          path: '/v1/data-assets/DA11115',
          ifMatch: '"3"',
          document: {
            data: {
              type: 'dataAssets',
              id: 'DA11115',
              relationships: {
                informationAsset: {
                  data: { type: 'informationAssets', id: ids.other }
                }
              }
            }
          }
        }
      ])
    })

    test('Should log that it was saved, with identifiers only', async () => {
      stubInformationAssetApi()
      logs.clear()

      await submitForm(server, chooseAddress, { informationAsset: ids.other })

      const saved = logs.entries.find(({ args }) =>
        JSON.stringify(args).includes('information-asset-chosen')
      )
      expect(saved.args[0].record).toEqual({
        type: 'dataAssets',
        id: 'DA11115',
        dataAsset: 'DA11115'
      })
      expect(logs.text()).not.toContain('Another Information Asset')
    })

    test('Should return to "Check before you publish" when the user came from there', async () => {
      restore = markBuilt('publish')
      stubInformationAssetApi()

      const { response } = await submitForm(
        server,
        `${chooseAddress}?return=publish`,
        { informationAsset: ids.other, return: 'publish' }
      )

      expect(response.headers.location).toBe(`${base}/publish`)
    })

    test.each([
      ['nothing chosen', {}],
      ['an empty choice', { informationAsset: '' }],
      [
        'one that was not offered',
        { informationAsset: '00000000-0000-4000-8000-000000000999' }
      ],
      ['a value that is not an ID', { informationAsset: 'x'.repeat(65) }]
    ])(
      'Should refuse %s with a message on the radios, and send nothing',
      async (_name, fields) => {
        const state = stubInformationAssetApi()

        const { response, $ } = await submitForm(server, chooseAddress, fields)

        expect(response.statusCode).toBe(statusCodes.badRequest)
        expect($('title').text()).toContain('Error: ')
        expect(summaryOf($)).toEqual([[chooseMessage, '#informationAsset']])
        expect(normalise($('#informationAsset-error').text())).toBe(
          `Error: ${chooseMessage}`
        )
        expect(changes(state)).toHaveLength(0)
        await expectNoAccessibilityViolations(response.payload)
      }
    )

    test('Should refuse more than one choice, as a form that was changed, with the problem page', async () => {
      const state = stubInformationAssetApi()

      const { response } = await submitForm(server, chooseAddress, {
        informationAsset: [ids.example, ids.other]
      })

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(changes(state)).toHaveLength(0)
    })

    test('Should not save when the user chooses to add a new one, and go to the page that adds it', async () => {
      const state = stubInformationAssetApi()

      const { response } = await submitForm(server, chooseAddress, {
        informationAsset: 'new'
      })

      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(response.headers.location).toBe(addAddress)
      expect(changes(state)).toHaveLength(0)
    })

    test('Should keep the user where they came from, when they came from "Check before you publish"', async () => {
      const state = stubInformationAssetApi()

      const { response } = await submitForm(server, chooseAddress, {
        informationAsset: 'new',
        return: 'publish'
      })

      expect(response.headers.location).toBe(`${addAddress}?return=publish`)
      expect(changes(state)).toHaveLength(0)
    })

    describe('When there is no information asset to choose from', () => {
      test('Should send the user straight to the page that adds one, with no choice to make', async () => {
        const state = stubInformationAssetApi({ assets: [] })

        const { response } = await createBrowser(server).get(chooseAddress)

        expect(response.statusCode).toBe(statusCodes.seeOther)
        expect(response.headers.location).toBe(`${addAddress}?adding=yes`)
        expect(changes(state)).toHaveLength(0)
      })

      test('Should keep where the user came from', async () => {
        stubInformationAssetApi({ assets: [] })

        const { response } = await createBrowser(server).get(
          `${chooseAddress}?return=publish`
        )

        expect(response.headers.location).toBe(
          `${addAddress}?adding=yes&return=publish`
        )
      })

      test('Should give the page that adds one a back link to the summary, not to a choice that has nothing in it', async () => {
        stubInformationAssetApi({ assets: [] })

        const { response, $ } = await createBrowser(server).get(
          `${addAddress}?adding=yes`
        )

        expect($('.govuk-back-link').attr('href')).toBe(informationAssetAddress)
        expect($('input[name="adding"]').attr('value')).toBe('yes')
        await expectNoAccessibilityViolations(response.payload)
      })

      test('Should add the information asset and link the data asset, and go back to the summary', async () => {
        const state = stubInformationAssetApi({ assets: [] })

        const { response } = await submitForm(
          server,
          `${addAddress}?adding=yes`,
          {
            adding: 'yes',
            name: 'Example New Information Asset',
            securityClassification: 'OFFICIAL',
            retentionPeriodDescription: '7 years after the last movement'
          }
        )

        expect(response.statusCode).toBe(statusCodes.seeOther)
        expect(response.headers.location).toBe(informationAssetAddress)
        expect(changes(state).map(({ method }) => method)).toEqual([
          'POST',
          'PATCH'
        ])
      })

      test('Should offer no "or" when the choice is drawn again with nothing listed, only to add a new one', async () => {
        stubInformationAssetApi({ assets: [] })
        const browser = createBrowser(server)
        await browser.get(chooseAddress)

        const { response, $ } = await browser.post(chooseAddress, {
          revision: '3'
        })

        expect(response.statusCode).toBe(statusCodes.badRequest)
        expect($('.govuk-radios__divider')).toHaveLength(0)
        expect(radiosOf($)).toEqual([
          ['Add a new information asset', '', 'new']
        ])
      })
    })

    test('Should show UNKNOWN_INFORMATION_ASSET as the same message on the radios, keeping the choice', async () => {
      stubInformationAssetApi({
        answer: () =>
          fieldErrorAnswer(404, 'UNKNOWN_INFORMATION_ASSET', memberPointer)
      })

      const { response, $ } = await submitForm(server, chooseAddress, {
        informationAsset: ids.other
      })

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(summaryOf($)).toEqual([[chooseMessage, '#informationAsset']])
      expect($('.govuk-radios__input:checked').val()).toBe(ids.other)
    })

    test('Should show the new value, named, when someone else changed the information asset first (412)', async () => {
      const state = stubInformationAssetApi({
        answer: () => apiError(412, 'REVISION_MISMATCH')
      })
      const browser = createBrowser(server)
      await browser.get(chooseAddress)
      state.revision = 8
      state.document.data.relationships.informationAsset.data.id = ids.other

      const { response, $ } = await browser.post(chooseAddress, {
        revision: '3',
        informationAsset: ids.example
      })

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(normalise($('.govuk-error-summary__title').text())).toBe(
        'Someone else changed this data asset after you opened this page'
      )
      expect(summaryOf($)).toEqual([
        [
          'Someone else changed this to Another Information Asset. Check your answer, then save it again',
          '#informationAsset'
        ]
      ])
      expect($('.govuk-radios__input:checked').val()).toBe(ids.example)
      expect($('input[name="revision"]').attr('value')).toBe('8')
      await expectNoAccessibilityViolations(response.payload)
    })

    test('Should show the refusal page when the data asset was retired after the user opened the page', async () => {
      stubInformationAssetApi({
        answer: () => fieldErrorAnswer(409, 'RETIRED_IS_READ_ONLY')
      })

      const { response, $ } = await submitForm(server, chooseAddress, {
        informationAsset: ids.other
      })

      expect(response.statusCode).toBe(statusCodes.conflict)
      expect(normalise($('h1').text())).toBe(
        'You cannot change Example Animal Movements'
      )
      expect($('.govuk-error-summary')).toHaveLength(0)
    })

    test('Should show the problem page, with nothing from the backend, when the backend fails', async () => {
      stubInformationAssetApi({
        answer: () => apiError(500, 'UNEXPECTED')
      })

      const { response, $ } = await submitForm(server, chooseAddress, {
        informationAsset: ids.other
      })

      expect(response.statusCode).toBe(statusCodes.serviceUnavailable)
      expect(normalise($('h1').text())).toBe(
        'Sorry, there is a problem with the service'
      )
    })
  })

  describe('Adding an information asset', () => {
    const typed = {
      name: 'Example New Information Asset',
      securityClassification: 'OFFICIAL',
      retentionPeriodDescription: '7 years after the last movement'
    }

    test('Should ask for a name, a security classification and how long the data is kept, with nothing filled in, a back link to the choice, and a button that names the action', async () => {
      stubInformationAssetApi()

      const { response, $ } = await createBrowser(server).get(addAddress)

      expect(response.statusCode).toBe(statusCodes.ok)
      expect($('title').text()).toContain(
        'Add a new information asset – Livestock Data Catalogue'
      )
      expect(normalise($('h1').text())).toBe('Add a new information asset')
      expect(
        $('main label, main legend:not(.govuk-fieldset__legend--l)')
          .toArray()
          .filter((label) => !$(label).hasClass('govuk-radios__label'))
          .map((label) => normalise($(label).text()))
      ).toEqual([
        'Name',
        'Security classification',
        'How long is the data kept?'
      ])
      expect(normalise($('#name-hint').text())).toBe(
        'For example, Livestock Traceability Records'
      )
      expect(normalise($('#retentionPeriodDescription-hint').text())).toBe(
        'For example, 7 years after the last movement'
      )
      expect(
        $('input[name="securityClassification"]')
          .toArray()
          .map((radio) => $(radio).attr('value'))
      ).toEqual(['OFFICIAL', 'OFFICIAL_SENSITIVE'])
      expect($('.govuk-radios__input:checked')).toHaveLength(0)
      expect($('#name').val() ?? '').toBe('')
      expect(normalise($('main form button').text())).toBe(
        'Add information asset'
      )
      expect($('.govuk-back-link').attr('href')).toBe(chooseAddress)
      await expectNoAccessibilityViolations(response.payload)
    })

    test('Should warn on a published data asset that saving takes it out of the catalogue', async () => {
      stubInformationAssetApi({
        document: informationAssetDocument({ state: 'PUBLISHED' })
      })

      const { response, $ } = await createBrowser(server).get(addAddress)

      expect(normalise($('.govuk-warning-text').text())).toBe(
        `! Warning ${takesItOut}`
      )
      await expectNoAccessibilityViolations(response.payload)
    })

    test('Should show "Page not found" for a retired data asset', async () => {
      stubInformationAssetApi({
        document: informationAssetDocument({ state: 'RETIRED' })
      })

      const { response } = await createBrowser(server).get(addAddress)

      expect(response.statusCode).toBe(statusCodes.notFound)
    })

    test('Should add the information asset, with no revision because it is in a list of its own, then link the data asset to it with the revision the page was opened at', async () => {
      const state = stubInformationAssetApi()

      const { response } = await submitForm(server, addAddress, typed)

      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(response.headers.location).toBe(informationAssetAddress)
      const [post, patch] = changes(state)
      expect(post).toMatchObject({
        method: 'POST',
        path: informationAssetsPath,
        ifMatch: null
      })
      expect(post.document).toEqual({
        data: {
          type: 'informationAssets',
          attributes: {
            name: typed.name,
            retentionPeriodDescription: typed.retentionPeriodDescription
          },
          relationships: {
            securityClassification: {
              data: { type: 'securityClassifications', id: 'OFFICIAL' }
            }
          }
        }
      })
      expect(patch).toEqual({
        method: 'PATCH',
        path: '/v1/data-assets/DA11115',
        ifMatch: '"3"',
        document: {
          data: {
            type: 'dataAssets',
            id: 'DA11115',
            relationships: {
              informationAsset: {
                data: { type: 'informationAssets', id: ids.created }
              }
            }
          }
        }
      })
    })

    test('Should log that the information asset was added, with its ID, never its name', async () => {
      stubInformationAssetApi()
      logs.clear()

      await submitForm(server, addAddress, typed)

      const saved = logs.entries.find(({ args }) =>
        JSON.stringify(args).includes('information-asset-added')
      )
      expect(saved.args[0].record).toEqual({
        type: 'informationAssets',
        id: ids.created,
        dataAsset: 'DA11115'
      })
      expect(logs.text()).not.toContain(typed.name)
      expect(logs.text()).not.toContain(typed.retentionPeriodDescription)
    })

    test('Should leave the "draft again" banner for the summary when adding sent a published data asset back to Draft', async () => {
      stubInformationAssetApi({
        document: informationAssetDocument({ state: 'PUBLISHED' }),
        returnedToDraft: true
      })
      const browser = createBrowser(server)
      await browser.get(addAddress)
      await browser.post(addAddress, { revision: '3', ...typed })

      const next = await browser.get(informationAssetAddress)

      expect(
        normalise(next.$('.govuk-notification-banner__content').text())
      ).toBe(draftAgain)
    })

    test.each([
      ['no name', { name: '' }, 'Enter a name', '#name'],
      [
        'a name over 200 characters',
        { name: 'n'.repeat(201) },
        'Name must be 200 characters or fewer',
        '#name'
      ],
      [
        'no security classification',
        { securityClassification: undefined },
        classificationMessage,
        '#securityClassification'
      ],
      [
        'a security classification that is not on the list',
        { securityClassification: 'TOP_SECRET' },
        classificationMessage,
        '#securityClassification'
      ],
      [
        'no retention period',
        { retentionPeriodDescription: '   ' },
        'Enter how long the data is kept',
        '#retentionPeriodDescription'
      ],
      [
        'a retention period over 2,000 characters',
        { retentionPeriodDescription: 'r'.repeat(2001) },
        'Retention period must be 2,000 characters or fewer',
        '#retentionPeriodDescription'
      ]
    ])(
      'Should refuse %s, and send nothing',
      async (_name, fields, message, target) => {
        const state = stubInformationAssetApi()
        const answers = Object.fromEntries(
          Object.entries({ ...typed, ...fields }).filter(
            ([, value]) => value !== undefined
          )
        )

        const { response, $ } = await submitForm(server, addAddress, answers)

        expect(response.statusCode).toBe(statusCodes.badRequest)
        expect($('title').text()).toContain('Error: ')
        expect(summaryOf($)).toEqual([[message, target]])
        expect(changes(state)).toHaveLength(0)
        await expectNoAccessibilityViolations(response.payload)
      }
    )

    test('Should show every problem at once, in the order of the questions, and keep what was typed', async () => {
      stubInformationAssetApi()

      const { response, $ } = await submitForm(server, addAddress, {
        name: '',
        retentionPeriodDescription: ''
      })

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(summaryOf($)).toEqual([
        ['Enter a name', '#name'],
        [classificationMessage, '#securityClassification'],
        ['Enter how long the data is kept', '#retentionPeriodDescription']
      ])
    })

    test.each([
      [
        'NAME_IN_USE',
        409,
        '/data/attributes/name',
        'An information asset with this name already exists',
        '#name'
      ],
      [
        'UNKNOWN_CODE',
        404,
        '/data/relationships/securityClassification',
        classificationMessage,
        '#securityClassification'
      ],
      [
        'TOO_LONG',
        400,
        '/data/attributes/retentionPeriodDescription',
        'Retention period must be 2,000 characters or fewer',
        '#retentionPeriodDescription'
      ]
    ])(
      'Should show %s on its field, keep the answers, and not link the data asset',
      async (code, status, pointer, message, target) => {
        const state = stubInformationAssetApi({
          answer: () => fieldErrorAnswer(status, code, pointer)
        })

        const { response, $ } = await submitForm(server, addAddress, typed)

        expect(response.statusCode).toBe(statusCodes.badRequest)
        expect(summaryOf($)).toEqual([[message, target]])
        expect($('#name').val()).toBe(typed.name)
        expect($('.govuk-radios__input:checked').val()).toBe('OFFICIAL')
        expect(changes(state)).toHaveLength(1)
      }
    )

    describe('When someone else changed the data asset after the information asset was added (412)', () => {
      function stubRefusedLink() {
        return stubInformationAssetApi({
          overrides: {
            'PATCH /v1/data-assets/DA11115': () =>
              apiError(412, 'REVISION_MISMATCH')
          }
        })
      }

      test('Should say it was added and not linked, with a link to choose it, and not add it again', async () => {
        const state = stubRefusedLink()
        const browser = createBrowser(server)
        await browser.get(addAddress)
        state.revision = 5

        const { response, $ } = await browser.post(addAddress, {
          revision: '3',
          ...typed
        })

        expect(response.statusCode).toBe(statusCodes.conflict)
        expect(normalise($('h1').text())).toBe(
          'Example New Information Asset was added'
        )
        expect(normalise($('main p.govuk-body').first().text())).toBe(
          'Someone else changed this data asset after you opened the page, so Example New Information Asset was not linked to it.'
        )
        expect(
          $('main a:contains("Choose the information asset")').attr('href')
        ).toBe(chooseAddress)
        expect($('.govuk-error-summary')).toHaveLength(0)
        expect(
          changes(state).map(({ method, path }) => `${method} ${path}`)
        ).toEqual([`POST ${informationAssetsPath}`])
        await expectNoAccessibilityViolations(response.payload)
      })

      test('Should keep where the user came from in the link, and log that the information asset was added', async () => {
        restore = markBuilt('publish')
        stubRefusedLink()
        const browser = createBrowser(server)
        await browser.get(addAddress)
        logs.clear()

        const { $ } = await browser.post(addAddress, {
          revision: '3',
          return: 'publish',
          ...typed
        })

        expect(
          $('main a:contains("Choose the information asset")').attr('href')
        ).toBe(`${chooseAddress}?return=publish`)
        const saved = logs.entries.find(({ args }) =>
          JSON.stringify(args).includes('information-asset-added')
        )
        expect(saved.args[0].record).toEqual({
          type: 'informationAssets',
          id: ids.created,
          dataAsset: 'DA11115'
        })
      })
    })

    test('Should show the refusal page when the data asset was retired after the user opened the page', async () => {
      stubInformationAssetApi({
        overrides: {
          'PATCH /v1/data-assets/DA11115': () =>
            fieldErrorAnswer(409, 'RETIRED_IS_READ_ONLY')
        }
      })

      const { response, $ } = await submitForm(server, addAddress, typed)

      expect(response.statusCode).toBe(statusCodes.conflict)
      expect(normalise($('h1').text())).toBe(
        'You cannot change Example Animal Movements'
      )
    })
  })

  describe('Who may use the pages', () => {
    test.each([
      ['a catalogue user', ['CatalogueUser']],
      ['someone with only the reserved DataOwner role', ['DataOwner']]
    ])(
      'Should show "Page not found" to %s on every page, GET and POST, and send nothing to the API',
      async (_who, roles) => {
        stubInformationAssetApi({ roles })
        const browser = createBrowser(server)
        await browser.get('/privacy')

        for (const url of [
          informationAssetAddress,
          chooseAddress,
          addAddress
        ]) {
          const get = await browser.get(url)
          const post = await browser.post(url, {
            revision: '3',
            informationAsset: ids.other
          })

          expect(get.response.statusCode, url).toBe(statusCodes.notFound)
          expect(normalise(get.$('h1').text()), url).toBe('Page not found')
          expect(post.response.statusCode, url).toBe(statusCodes.notFound)
        }
        expect(calls().filter((call) => !call.endsWith('/v1/me'))).toHaveLength(
          0
        )
      }
    )

    test('Should show "Page not found" when the API says the user does not manage the data asset, and read no list', async () => {
      const document = informationAssetDocument()
      document.data.meta.permissions.canManage = false
      stubInformationAssetApi({ document })

      const choose = await createBrowser(server).get(chooseAddress)
      const summary = await createBrowser(server).get(informationAssetAddress)

      expect(choose.response.statusCode).toBe(statusCodes.notFound)
      expect(summary.response.statusCode).toBe(statusCodes.notFound)
      expect(calls()).not.toContain(`GET ${informationAssetsPath}`)
    })

    test('Should show "Page not found" for an identifier that is not one, with no call to the API', async () => {
      stubInformationAssetApi()

      const { response } = await createBrowser(server).get(
        '/manage/data-assets/DAIIIII/information-asset/choose'
      )

      expect(response.statusCode).toBe(statusCodes.notFound)
      expect(calls().filter((call) => !call.endsWith('/v1/me'))).toHaveLength(0)
    })

    test('Should refuse a POST with no CSRF token, and send nothing to the API', async () => {
      const state = stubInformationAssetApi()
      const browser = createBrowser(server)
      await browser.get(chooseAddress)

      const { response } = await browser.post(
        chooseAddress,
        { revision: '3', informationAsset: ids.other },
        { crumb: null }
      )

      expect(response.statusCode).toBe(statusCodes.forbidden)
      expect(changes(state)).toHaveLength(0)
    })
  })
})
