import { statusCodes } from '#/server/common/constants/status-codes.js'
import { clearReferenceDataCache } from '#/server/common/helpers/catalogue-api/reference-data.js'
import { createServer } from '#/server/server.js'
import { captureLogs, normalise } from '#/test-helpers/admin.js'
import { expectNoAccessibilityViolations } from '#/test-helpers/axe.js'
import { createBrowser } from '#/test-helpers/browser.js'
import { apiError } from '#/test-helpers/catalogue-stubs.js'
import { dataAssetAnswer } from '#/test-helpers/manage-data-asset.js'
import { fieldErrorAnswer } from '#/test-helpers/records.js'
import {
  addAddress,
  dataAssetAddress,
  ids,
  relatedAddress,
  relatedDocument,
  relationshipsPath,
  stubRelatedApi,
  webAddressAddress
} from '#/test-helpers/related-resources.js'

/**
 * Adding a related resource takes up to 3 pages (UI-PAGES.md section 5.9, S16,
 * journeys 2 and 3 criteria 8, 15 and 16): the first asks how it is related and
 * whether it is in the catalogue and keeps the answers in the session, and the
 * third, for one outside the catalogue, asks for its web address and saves it.
 * The second, which searches, is in related-search.test.js.
 */

const takesItOut =
  'Catalogue users will see this change as soon as you save it.'
const draftAgain =
  'Example Animal Movements is a draft again. Catalogue users cannot see it until you publish it again.'
const typeMessage = 'Select how it is related'
const inCatalogueMessage =
  'Select yes if the related resource is in this catalogue'
const webAddressMessage =
  'Enter a web address in the correct format, like https://www.example.com/reports'
const address = 'https://www.example.gov.uk/reports'

describe('Adding a related resource (UI-PAGES.md section 5.9)', () => {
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

  function summaryOf($) {
    return $('.govuk-error-summary__list a')
      .toArray()
      .map((link) => [normalise($(link).text()), $(link).attr('href')])
  }

  /** Answers the first page, as a user does, and returns the browser */
  async function startWith(
    browser,
    { relationshipType = 'DERIVED_FROM', isInCatalogue = 'no' } = {}
  ) {
    await browser.get(addAddress)
    return browser.post(addAddress, {
      revision: '3',
      relationshipType,
      isInCatalogue
    })
  }

  describe('The first page: how it is related, and whether it is in the catalogue', () => {
    test('Should ask both questions, each in its own fieldset with a clear legend, with the types as the API lists them, and a Continue button because nothing is saved yet', async () => {
      stubRelatedApi()

      const { response, $ } = await createBrowser(server).get(addAddress)

      expect(response.statusCode).toBe(statusCodes.ok)
      expect($('title').text()).toContain(
        'Add a related resource – Livestock Data Catalogue'
      )
      expect(normalise($('h1').text())).toBe('Add a related resource')
      expect(normalise($('.govuk-caption-l').text())).toBe(
        'Example Animal Movements'
      )
      expect(
        $('fieldset legend')
          .toArray()
          .map((legend) => normalise($(legend).text()))
      ).toEqual(['How is it related?', 'Is it in this catalogue?'])
      expect(
        $('input[name="relationshipType"]')
          .toArray()
          .map((radio) => [
            $(radio).attr('value'),
            normalise($(`label[for="${$(radio).attr('id')}"]`).text())
          ])
      ).toEqual([
        ['DERIVED_FROM', 'Derived from'],
        ['RELATED_TO', 'Related to'],
        ['REFERENCED_BY', 'Referenced by'],
        ['REPLACES', 'Replaces'],
        ['REPLACED_BY', 'Replaced by']
      ])
      // A type's description only repeats its name
      expect(
        $('input[name="relationshipType"]')
          .first()
          .closest('.govuk-radios')
          .find('.govuk-hint')
      ).toHaveLength(0)
      expect(
        $('.govuk-radios--inline input[name="isInCatalogue"]')
      ).toHaveLength(2)
      expect($('.govuk-radios__input:checked')).toHaveLength(0)
      expect(normalise($('main form button').text())).toBe('Continue')
      expect($('.govuk-back-link').attr('href')).toBe(relatedAddress)
      await expectNoAccessibilityViolations(response.payload)
    })

    test('Should say on a published data asset that a change is seen at once, because a related resource is not material', async () => {
      stubRelatedApi({ document: relatedDocument({ state: 'PUBLISHED' }) })

      const { response, $ } = await createBrowser(server).get(addAddress)

      expect(normalise($('.govuk-inset-text').text())).toBe(takesItOut)
      expect($('.govuk-warning-text')).toHaveLength(0)
      await expectNoAccessibilityViolations(response.payload)
    })

    test('Should show "Page not found" for a retired data asset', async () => {
      stubRelatedApi({ document: relatedDocument({ state: 'RETIRED' }) })

      const { response } = await createBrowser(server).get(addAddress)

      expect(response.statusCode).toBe(statusCodes.notFound)
    })

    test.each([
      ['yes', dataAssetAddress],
      ['no', webAddressAddress]
    ])(
      'Should go to the right page when the answer to "Is it in this catalogue?" is %s, and save nothing',
      async (isInCatalogue, next) => {
        const state = stubRelatedApi()

        const { response } = await startWith(createBrowser(server), {
          isInCatalogue
        })

        expect(response.statusCode).toBe(statusCodes.seeOther)
        expect(response.headers.location).toBe(next)
        expect(changes(state)).toHaveLength(0)
      }
    )

    test('Should keep where the user came from, in the address of the next page', async () => {
      stubRelatedApi()
      const browser = createBrowser(server)
      await browser.get(addAddress)

      const { response } = await browser.post(addAddress, {
        revision: '3',
        relationshipType: 'DERIVED_FROM',
        isInCatalogue: 'no',
        return: 'publish'
      })

      expect(response.headers.location).toBe(
        `${webAddressAddress}?return=publish`
      )
    })

    test('Should show the answers again when the user comes back from the next page', async () => {
      stubRelatedApi()
      const browser = createBrowser(server)
      await startWith(browser, {
        relationshipType: 'REPLACES',
        isInCatalogue: 'yes'
      })

      const { $ } = await browser.get(addAddress)

      expect($('input[name="relationshipType"]:checked').val()).toBe('REPLACES')
      expect($('input[name="isInCatalogue"]:checked').val()).toBe('yes')
    })

    test.each([
      [
        'nothing answered',
        {},
        [
          [typeMessage, '#relationshipType'],
          [inCatalogueMessage, '#isInCatalogue']
        ]
      ],
      [
        'a type that was not offered',
        { relationshipType: 'MADE_UP', isInCatalogue: 'yes' },
        [[typeMessage, '#relationshipType']]
      ],
      [
        'an answer that is neither yes nor no',
        { relationshipType: 'REPLACES', isInCatalogue: 'maybe' },
        [[inCatalogueMessage, '#isInCatalogue']]
      ]
    ])(
      'Should refuse %s, with a message on each question, and keep what was answered',
      async (_name, fields, expected) => {
        const state = stubRelatedApi()
        const browser = createBrowser(server)
        await browser.get(addAddress)

        const { response, $ } = await browser.post(addAddress, {
          revision: '3',
          ...fields
        })

        expect(response.statusCode).toBe(statusCodes.badRequest)
        expect($('title').text()).toContain('Error: ')
        expect(summaryOf($)).toEqual(expected)
        expect(changes(state)).toHaveLength(0)
        await expectNoAccessibilityViolations(response.payload)
      }
    )

    test('Should keep nothing when the answers are refused', async () => {
      stubRelatedApi()
      const browser = createBrowser(server)
      await browser.get(addAddress)
      await browser.post(addAddress, {
        revision: '3',
        relationshipType: 'REPLACES'
      })

      const { response } = await browser.get(webAddressAddress)

      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(response.headers.location).toBe(addAddress)
    })

    test('Should refuse a type typed twice, as a form that was changed', async () => {
      stubRelatedApi()
      const browser = createBrowser(server)
      await browser.get(addAddress)

      const { response } = await browser.post(addAddress, {
        revision: '3',
        relationshipType: ['REPLACES', 'REPLACED_BY'],
        isInCatalogue: 'yes'
      })

      expect(response.statusCode).toBe(statusCodes.badRequest)
    })
  })

  describe('Starting again', () => {
    test.each([dataAssetAddress, webAddressAddress])(
      'Should send the user to the first page when they open %s without having been through it, and read nothing from the API about the list',
      async (url) => {
        const state = stubRelatedApi()

        const { response } = await createBrowser(server).get(url)

        expect(response.statusCode).toBe(statusCodes.seeOther)
        expect(response.headers.location).toBe(addAddress)
        expect(changes(state)).toHaveLength(0)
      }
    )

    test.each([dataAssetAddress, webAddressAddress])(
      'Should send the user to the first page when they send the form of %s without having been through it, and save nothing',
      async (url) => {
        const state = stubRelatedApi()
        const browser = createBrowser(server)
        await browser.get(addAddress)

        const { response } = await browser.post(url, {
          revision: '3',
          targetResourceIdentifier: address
        })

        expect(response.headers.location).toBe(addAddress)
        expect(changes(state)).toHaveLength(0)
      }
    )

    test.each([dataAssetAddress, webAddressAddress])(
      'Should send the user to the first page from %s when their answers were kept more than 30 minutes ago',
      async (url) => {
        vi.useFakeTimers({
          toFake: ['Date'],
          now: new Date('2026-12-08T10:00:00Z')
        })
        try {
          stubRelatedApi()
          const browser = createBrowser(server)
          await startWith(browser)

          const fresh = await browser.get(url)
          vi.setSystemTime(new Date('2026-12-08T10:31:00Z'))
          const stale = await browser.get(url)

          expect(fresh.response.statusCode).toBe(statusCodes.ok)
          expect(stale.response.statusCode).toBe(statusCodes.seeOther)
          expect(stale.response.headers.location).toBe(addAddress)
        } finally {
          vi.useRealTimers()
        }
      }
    )

    test('Should not use the answers kept for another data asset', async () => {
      stubRelatedApi()
      const browser = createBrowser(server)
      await startWith(browser)
      const other = relatedDocument()
      other.data.id = 'DA11116'
      stubRelatedApi({
        overrides: {
          'GET /v1/data-assets/DA11116': () => dataAssetAnswer(other)
        }
      })

      const { response } = await browser.get(
        '/manage/data-assets/DA11116/related-resources/add/web-address'
      )

      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(response.headers.location).toBe(
        '/manage/data-assets/DA11116/related-resources/add'
      )
    })

    test('Should show "Page not found", not a redirect, for a retired data asset', async () => {
      stubRelatedApi({ document: relatedDocument({ state: 'RETIRED' }) })

      const { response } = await createBrowser(server).get(webAddressAddress)

      expect(response.statusCode).toBe(statusCodes.notFound)
    })
  })

  describe('The web address page', () => {
    async function open(options) {
      const browser = createBrowser(server)
      await startWith(browser)
      return { browser, ...(await browser.get(webAddressAddress)), options }
    }

    test('Should ask for a web address that is not spell-checked, with a format example and a warning about keys, and for the description, with a back link to the first page', async () => {
      stubRelatedApi()

      const { response, $ } = await open()

      expect(response.statusCode).toBe(statusCodes.ok)
      expect($('title').text()).toContain(
        'What is its web address? – Livestock Data Catalogue'
      )
      expect(normalise($('h1').text())).toBe('What is its web address?')
      expect(
        $('main label')
          .toArray()
          .map((label) => normalise($(label).text()))
      ).toEqual(['Web address', 'Describe the relationship (optional)'])
      expect($('#targetResourceIdentifier').attr('spellcheck')).toBe('false')
      expect(normalise($('#targetResourceIdentifier-hint').text())).toBe(
        'For example, https://www.example.com/reports – do not include keys, tokens or passwords in the address'
      )
      expect($('.govuk-character-count').attr('data-maxlength')).toBe('2000')
      expect(normalise($('main form button').text())).toBe(
        'Add related resource'
      )
      expect($('.govuk-back-link').attr('href')).toBe(addAddress)
      await expectNoAccessibilityViolations(response.payload)
    })

    test('Should say on a published data asset that a change is seen at once', async () => {
      stubRelatedApi({ document: relatedDocument({ state: 'PUBLISHED' }) })

      const { $ } = await open()

      expect(normalise($('.govuk-inset-text').text())).toBe(takesItOut)
    })

    test('Should save the relationship with the type from the first page and the revision the page was opened at, and go back to the summary', async () => {
      const state = stubRelatedApi()
      const { browser } = await open()
      await startWith(browser, { relationshipType: 'REPLACES' })

      const { response } = await browser.post(webAddressAddress, {
        revision: '3',
        targetResourceIdentifier: `  ${address}  `,
        description: 'Reports about movements'
      })

      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(response.headers.location).toBe(relatedAddress)
      expect(changes(state)).toEqual([
        {
          method: 'POST',
          path: relationshipsPath,
          ifMatch: '"3"',
          document: {
            data: {
              type: 'dataAssetRelationships',
              attributes: {
                targetResourceIdentifier: address,
                description: 'Reports about movements'
              },
              relationships: {
                relationshipType: {
                  data: { type: 'relationshipTypes', id: 'REPLACES' }
                }
              }
            }
          }
        }
      ])
    })

    test('Should leave a description that was left blank out of what it sends, because the API takes no empty one', async () => {
      const state = stubRelatedApi()
      const { browser } = await open()

      await browser.post(webAddressAddress, {
        revision: '3',
        targetResourceIdentifier: address,
        description: ''
      })

      expect(changes(state)[0].document.data.attributes).toEqual({
        targetResourceIdentifier: address
      })
    })

    test('Should forget the answers once it is saved, so the next one starts afresh', async () => {
      stubRelatedApi()
      const { browser } = await open()
      await browser.post(webAddressAddress, {
        revision: '3',
        targetResourceIdentifier: address,
        description: ''
      })

      const first = await browser.get(addAddress)
      const next = await browser.get(webAddressAddress)

      expect(first.$('.govuk-radios__input:checked')).toHaveLength(0)
      expect(next.response.headers.location).toBe(addAddress)
    })

    test('Should log that it was saved, with identifiers only, never the address or the description', async () => {
      stubRelatedApi()
      const { browser } = await open()
      logs.clear()

      await browser.post(webAddressAddress, {
        revision: '3',
        targetResourceIdentifier: address,
        description: 'Reports about movements'
      })

      const saved = logs.entries.find(({ args }) =>
        JSON.stringify(args).includes('related-resource-added')
      )
      expect(saved.args[0].record).toEqual({
        type: 'dataAssetRelationships',
        id: ids.created,
        dataAsset: 'DA11115'
      })
      expect(logs.text()).not.toContain(address)
      expect(logs.text()).not.toContain('Reports about movements')
    })

    test('Should leave the "draft again" banner for the summary when the API says the data asset went back to Draft', async () => {
      stubRelatedApi({
        document: relatedDocument({ state: 'PUBLISHED' }),
        returnedToDraft: true
      })
      const { browser } = await open()
      await browser.post(webAddressAddress, {
        revision: '3',
        targetResourceIdentifier: address,
        description: ''
      })

      const next = await browser.get(relatedAddress)
      const again = await browser.get(relatedAddress)

      expect(
        normalise(next.$('.govuk-notification-banner__content').text())
      ).toBe(draftAgain)
      expect(again.$('.govuk-notification-banner')).toHaveLength(0)
    })

    test.each([
      ['no address', { targetResourceIdentifier: '' }, 'Enter the web address'],
      [
        'an address that is not one',
        { targetResourceIdentifier: 'www.example.gov.uk/reports' },
        webAddressMessage
      ],
      [
        'an http address, because it must be https',
        { targetResourceIdentifier: 'http://www.example.gov.uk/reports' },
        webAddressMessage
      ],
      [
        'a data asset identifier',
        { targetResourceIdentifier: 'DA11112' },
        webAddressMessage
      ],
      [
        'an address with a space in it',
        { targetResourceIdentifier: 'https://www.example.gov.uk/a b' },
        webAddressMessage
      ],
      [
        'an address over 2,048 characters',
        {
          targetResourceIdentifier: `https://example.gov.uk/${'a'.repeat(2048)}`
        },
        'Web address must be 2,048 characters or fewer'
      ]
    ])('Should refuse %s, and send nothing', async (_name, fields, message) => {
      const state = stubRelatedApi()
      const { browser } = await open()

      const { response, $ } = await browser.post(webAddressAddress, {
        revision: '3',
        description: '',
        ...fields
      })

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect($('title').text()).toContain('Error: ')
      expect(summaryOf($)).toEqual([[message, '#targetResourceIdentifier']])
      expect(changes(state)).toHaveLength(0)
      await expectNoAccessibilityViolations(response.payload)
    })

    test.each([
      'https://www.example.gov.uk/reports?access_token=abc',
      'https://www.example.gov.uk/reports?page=2&API-Key=abc',
      'https://www.example.gov.uk/reports#signature=abc'
    ])(
      'Should refuse %s, which has a credential in it, and send nothing',
      async (credentialAddress) => {
        const state = stubRelatedApi()
        const { browser } = await open()

        const { response, $ } = await browser.post(webAddressAddress, {
          revision: '3',
          targetResourceIdentifier: credentialAddress,
          description: ''
        })

        expect(response.statusCode).toBe(statusCodes.badRequest)
        expect(summaryOf($)).toEqual([
          [
            'Remove keys, tokens and passwords from the address',
            '#targetResourceIdentifier'
          ]
        ])
        expect($('#targetResourceIdentifier').val()).toBe(credentialAddress)
        expect(changes(state)).toHaveLength(0)
        await expectNoAccessibilityViolations(response.payload)
      }
    )

    test('Should accept an address with other parameters in it', async () => {
      const state = stubRelatedApi()
      const { browser } = await open()

      const { response } = await browser.post(webAddressAddress, {
        revision: '3',
        targetResourceIdentifier:
          'https://www.example.gov.uk/reports?page=2&tokenizer=x',
        description: ''
      })

      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(changes(state)).toHaveLength(1)
    })

    test('Should refuse a description over 2,000 characters, keeping what was typed', async () => {
      const state = stubRelatedApi()
      const { browser } = await open()

      const { response, $ } = await browser.post(webAddressAddress, {
        revision: '3',
        targetResourceIdentifier: address,
        description: 'd'.repeat(2001)
      })

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(summaryOf($)).toEqual([
        ['Description must be 2,000 characters or fewer', '#description']
      ])
      expect($('#targetResourceIdentifier').val()).toBe(address)
      expect(changes(state)).toHaveLength(0)
    })

    test.each([
      ['INVALID_RELATIONSHIP_TARGET', 422, webAddressMessage],
      [
        'RELATIONSHIP_ALREADY_RECORDED',
        409,
        'This data asset already has this relationship'
      ],
      ['LIST_FULL', 409, 'A data asset can have up to 100 related resources']
    ])(
      'Should show %s on the web address, whether or not the API names the member, and keep the answers',
      async (code, status, message) => {
        stubRelatedApi({ answer: () => fieldErrorAnswer(status, code) })
        const { browser } = await open()

        const { response, $ } = await browser.post(webAddressAddress, {
          revision: '3',
          targetResourceIdentifier: address,
          description: 'Typed'
        })

        expect(response.statusCode).toBe(statusCodes.badRequest)
        expect(summaryOf($)).toEqual([[message, '#targetResourceIdentifier']])
        expect($('#targetResourceIdentifier').val()).toBe(address)
        expect($('#description').val()).toBe('Typed')
      }
    )

    test('Should ask the user to choose how it is related again when the API no longer has the type', async () => {
      stubRelatedApi({
        answer: () =>
          fieldErrorAnswer(
            404,
            'UNKNOWN_CODE',
            '/data/relationships/relationshipType'
          )
      })
      const { browser } = await open()

      const { response, $ } = await browser.post(webAddressAddress, {
        revision: '3',
        targetResourceIdentifier: address,
        description: ''
      })

      expect(response.statusCode).toBe(statusCodes.conflict)
      expect(normalise($('h1').text())).toBe('Choose how it is related again')
      expect(
        $('main a:contains("Choose how it is related")').attr('href')
      ).toBe(addAddress)
      expect($('.govuk-error-summary')).toHaveLength(0)
    })

    test('Should show the page again, with the answers kept and the new revision, when someone else changed the data asset first (412)', async () => {
      const state = stubRelatedApi({
        answer: () => apiError(412, 'REVISION_MISMATCH')
      })
      const { browser } = await open()
      state.revision = 8

      const { response, $ } = await browser.post(webAddressAddress, {
        revision: '3',
        targetResourceIdentifier: address,
        description: 'Typed'
      })

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(normalise($('.govuk-error-summary__title').text())).toBe(
        'Someone else changed this data asset after you opened this page'
      )
      expect($('#targetResourceIdentifier').val()).toBe(address)
      expect($('input[name="revision"]').attr('value')).toBe('8')
      await expectNoAccessibilityViolations(response.payload)
    })

    test('Should show the refusal page when the data asset was retired after the user opened the page', async () => {
      stubRelatedApi({
        answer: () => fieldErrorAnswer(409, 'RETIRED_IS_READ_ONLY')
      })
      const { browser } = await open()

      const { response, $ } = await browser.post(webAddressAddress, {
        revision: '3',
        targetResourceIdentifier: address,
        description: ''
      })

      expect(response.statusCode).toBe(statusCodes.conflict)
      expect(normalise($('h1').text())).toBe(
        'You cannot change Example Animal Movements'
      )
    })

    test('Should show the problem page, with nothing from the backend, when the backend fails', async () => {
      stubRelatedApi({ answer: () => apiError(500, 'UNEXPECTED') })
      const { browser } = await open()

      const { response, $ } = await browser.post(webAddressAddress, {
        revision: '3',
        targetResourceIdentifier: address,
        description: ''
      })

      expect(response.statusCode).toBe(statusCodes.serviceUnavailable)
      expect(normalise($('h1').text())).toBe(
        'Sorry, there is a problem with the service'
      )
    })

    test('Should refuse a POST with no CSRF token, and send nothing', async () => {
      const state = stubRelatedApi()
      const { browser } = await open()

      const { response } = await browser.post(
        webAddressAddress,
        { revision: '3', targetResourceIdentifier: address, description: '' },
        { crumb: null }
      )

      expect(response.statusCode).toBe(statusCodes.forbidden)
      expect(changes(state)).toHaveLength(0)
    })

    test('Should keep where the user came from in the form, which is not a publication check', async () => {
      stubRelatedApi()
      const browser = createBrowser(server)
      await startWith(browser)

      const { $ } = await browser.get(`${webAddressAddress}?return=publish`)

      expect($('input[name="return"]').attr('value')).toBe('publish')
    })
  })
})
