import { statusCodes } from '#/server/common/constants/status-codes.js'
import { clearReferenceDataCache } from '#/server/common/helpers/catalogue-api/reference-data.js'
import { createServer } from '#/server/server.js'
import { captureLogs, normalise } from '#/test-helpers/admin.js'
import { expectNoAccessibilityViolations } from '#/test-helpers/axe.js'
import { createBrowser } from '#/test-helpers/browser.js'
import { backendRequests } from '#/test-helpers/catalogue-api.js'
import { apiError } from '#/test-helpers/catalogue-stubs.js'
import { checksPath } from '#/test-helpers/manage-data-asset.js'
import { includedRecord } from '#/test-helpers/data-asset-fixtures.js'
import {
  bareDistribution,
  base,
  distribution,
  distributionsAddress,
  distributionsDocument,
  ids,
  relationshipsOf,
  stubDistributionApi
} from '#/test-helpers/distributions.js'

/**
 * The distributions summary (UI-PAGES.md section 5.7, journeys 2 and 3
 * criteria 10, 16 and 22, S18 to S24): a card for each distribution, the
 * "Incomplete" tag, the link to each missing answer, the button to add one, and
 * the rules of a deprecated and a retired data asset (UQ13).
 */

const serviceName = 'Livestock Data Catalogue'
const takesItOut =
  'Saving a change will take this data asset out of the catalogue until you publish it again.'
const noneYet =
  'There are no distributions for this data asset. You need at least 1 to publish it.'
const cannotAdd = 'You cannot add a distribution to a deprecated data asset.'
const cannotAddOrRemove =
  'You cannot add a distribution to a deprecated data asset, or remove its only distribution.'
const apiAddress = `${distributionsAddress}/${ids.api}`
const bareAddress = `${distributionsAddress}/${ids.bare}`

describe('Distributions: the summary (UI-PAGES.md section 5.7)', () => {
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

  async function open(options = {}, { auth } = {}) {
    const state = stubDistributionApi(options)
    const browser =
      auth === undefined ? createBrowser(server) : createBrowser(server, auth)
    return { ...(await browser.get(distributionsAddress)), state }
  }

  const cardOf = ($, name) =>
    $('.govuk-summary-card')
      .toArray()
      .map((card) => $(card))
      .find((card) =>
        normalise(card.find('.govuk-summary-card__title').text()).startsWith(
          name
        )
      )

  const rowsOf = ($, card) =>
    card
      .find('.govuk-summary-list__row')
      .toArray()
      .map((row) => ({
        key: normalise($(row).find('.govuk-summary-list__key').text()),
        value: normalise($(row).find('.govuk-summary-list__value').text()),
        links: $(row)
          .find('.govuk-summary-list__value a')
          .toArray()
          .map((link) => [normalise($(link).text()), $(link).attr('href')]),
        actions: $(row)
          .find('.govuk-summary-list__actions a')
          .toArray()
          .map((link) => [normalise($(link).text()), $(link).attr('href')])
      }))

  const rowOf = ($, card, key) => rowsOf($, card).find((row) => row.key === key)

  const cardActionsOf = ($, card) =>
    card
      .find('.govuk-summary-card__actions a')
      .toArray()
      .map((link) => [normalise($(link).text()), $(link).attr('href')])

  describe('The page', () => {
    test('Should have its title, the data asset as the caption, the heading, and a back link and a link to return to the overview', async () => {
      const { response, $ } = await open()

      expect(response.statusCode).toBe(statusCodes.ok)
      expect($('title').text()).toContain(
        `Distributions: Example Animal Movements – ${serviceName}`
      )
      expect(normalise($('.govuk-caption-l').text())).toBe(
        'Example Animal Movements'
      )
      expect(normalise($('h1').text())).toBe('Distributions')
      expect($('.govuk-back-link').attr('href')).toBe(base)
      expect(
        $('main a')
          .toArray()
          .filter((link) => $(link).attr('href') === base)
          .map((link) => normalise($(link).text()))
      ).toContain('Return to Example Animal Movements')
    })

    test('Should show a card for each distribution, titled with its name, in the order the API gives them', async () => {
      const { $ } = await open()

      expect(
        $('.govuk-summary-card__title')
          .toArray()
          .map((title) => normalise($(title).text()))
      ).toEqual(['Example Movements API', 'Example Movements Events'])
      expect($('.govuk-summary-card__title-wrapper h2')).toHaveLength(2)
    })

    test('Should show a row for each answer, as names and never as codes, with the size and the data service', async () => {
      const { $ } = await open()

      const rows = rowsOf($, cardOf($, 'Example Movements API')).map(
        ({ key, value }) => [key, value]
      )
      expect(rows).toEqual([
        ['Name', 'Example Movements API'],
        ['Description', 'Movements as JSON over HTTPS'],
        ['Type', 'API'],
        ['Access method', 'REST API'],
        ['Format', 'JSON (application/json)'],
        ['Authentication', 'OAuth 2.0'],
        ['Licence', 'Open Government Licence 3.0'],
        ['Access address', 'https://api.example.gov.uk/movements'],
        ['Download address', 'https://data.example.gov.uk/movements.json'],
        ['Data service', 'Example Movements Service'],
        ['Version', '2.0'],
        ['Size', '2,500,000 bytes']
      ])
    })

    test('Should show the broker and the topic only for an event stream, and its broker as text, and an http address as text', async () => {
      const { $ } = await open()

      const events = cardOf($, 'Example Movements Events')
      expect(rowOf($, events, 'Broker address')).toMatchObject({
        value: 'amqps://broker.example.gov.uk:5671',
        links: []
      })
      expect(rowOf($, events, 'Topic').value).toBe('example.movements')
      expect(rowOf($, events, 'Access address')).toMatchObject({
        value: 'http://events.example.gov.uk/guide',
        links: []
      })
      const api = cardOf($, 'Example Movements API')
      expect(rowOf($, api, 'Broker address')).toBeUndefined()
      expect(rowOf($, api, 'Topic')).toBeUndefined()
    })

    test('Should link only an https address', async () => {
      const { $ } = await open()

      const api = cardOf($, 'Example Movements API')
      expect(rowOf($, api, 'Access address').links).toEqual([
        [
          'https://api.example.gov.uk/movements',
          'https://api.example.gov.uk/movements'
        ]
      ])
      expect(rowOf($, api, 'Download address').links).toHaveLength(1)
    })

    test('Should say "Not provided" for an optional answer left out', async () => {
      const { $ } = await open({
        document: distributionsDocument({
          distributions: [
            distribution({
              id: ids.api,
              attributes: { name: 'Example Movements API' },
              relationships: relationshipsOf()
            })
          ]
        })
      })

      const card = cardOf($, 'Example Movements API')
      for (const key of [
        'Description',
        'Access address',
        'Download address',
        'Data service',
        'Version',
        'Size'
      ]) {
        expect(rowOf($, card, key).value, key).toBe('Not provided')
      }
    })

    test('Should show a data service that has no address by its title, with no empty link, and pass the accessibility checks', async () => {
      const document = distributionsDocument()
      delete includedRecord(document, 'dataServices', ids.service).attributes
        .endpointReference
      const { response, $ } = await open({ document })

      expect(response.statusCode).toBe(statusCodes.ok)
      const row = rowOf($, cardOf($, 'Example Movements API'), 'Data service')
      expect(row.value).toBe('Example Movements Service')
      expect(row.links).toEqual([])
      expect($('a[href=""]')).toHaveLength(0)
      await expectNoAccessibilityViolations(response.payload)
    })

    test('Should show a name that is made of markup as text, and never as markup', async () => {
      const { $, response } = await open({
        document: distributionsDocument({
          distributions: [
            distribution({
              id: ids.api,
              attributes: { name: '<script>alert(1)</script>' },
              relationships: relationshipsOf()
            })
          ]
        })
      })

      expect(response.payload).not.toContain('<script>alert(1)</script>')
      expect(normalise($('.govuk-summary-card__title').text())).toBe(
        '<script>alert(1)</script>'
      )
    })
  })

  describe('Change and Remove', () => {
    test('Should give each row a Change link to its question, with hidden text that names the answer and the distribution', async () => {
      const { $ } = await open()

      const card = cardOf($, 'Example Movements API')
      expect(rowOf($, card, 'Name').actions).toEqual([
        ['Change name (Example Movements API)', `${apiAddress}/name`]
      ])
      expect(rowOf($, card, 'Description').actions[0][1]).toBe(
        `${apiAddress}/name`
      )
      expect(
        Object.fromEntries(
          rowsOf($, card).map(({ key, actions }) => [key, actions[0][1]])
        )
      ).toEqual({
        Name: `${apiAddress}/name`,
        Description: `${apiAddress}/name`,
        Type: `${apiAddress}/type`,
        'Access method': `${apiAddress}/access-method`,
        Format: `${apiAddress}/format`,
        Authentication: `${apiAddress}/authentication`,
        Licence: `${apiAddress}/licence`,
        'Access address': `${apiAddress}/addresses`,
        'Download address': `${apiAddress}/addresses`,
        'Data service': `${apiAddress}/data-service`,
        Version: `${apiAddress}/version-and-size`,
        Size: `${apiAddress}/version-and-size`
      })
      expect(
        $('.govuk-summary-list__actions a .govuk-visually-hidden')
          .toArray()
          .every((hidden) => normalise($(hidden).text()).includes('Example'))
      ).toBe(true)
    })

    test('Should give each card a Remove action with hidden text that names the distribution', async () => {
      const { $ } = await open()

      expect(cardActionsOf($, cardOf($, 'Example Movements API'))).toEqual([
        ['Remove distribution (Example Movements API)', `${apiAddress}/remove`]
      ])
      expect(
        cardActionsOf($, cardOf($, 'Example Movements Events'))[0][0]
      ).toBe('Remove distribution (Example Movements Events)')
    })

    test('Should link a required answer not given yet to its question, with no Change link', async () => {
      const { $ } = await open({
        document: distributionsDocument({ distributions: [bareDistribution()] })
      })

      const card = cardOf($, 'Example Bare Distribution')
      const missing = Object.fromEntries(
        rowsOf($, card)
          .filter(({ links }) => links.length > 0)
          .map(({ key, links, actions }) => [key, [links[0], actions]])
      )
      expect(missing).toEqual({
        Type: [
          [
            'Say what type of distribution Example Bare Distribution is',
            `${bareAddress}/type`
          ],
          []
        ],
        'Access method': [
          [
            'Say how Example Bare Distribution is accessed',
            `${bareAddress}/access-method`
          ],
          []
        ],
        Format: [
          [
            'Give the distribution Example Bare Distribution a format',
            `${bareAddress}/format`
          ],
          []
        ],
        Authentication: [
          [
            'Say what authentication Example Bare Distribution needs',
            `${bareAddress}/authentication`
          ],
          []
        ],
        Licence: [
          [
            'Give the distribution Example Bare Distribution a licence',
            `${bareAddress}/licence`
          ],
          []
        ]
      })
    })
  })

  describe('The "Incomplete" tag (S26)', () => {
    test('Should show a yellow "Incomplete" tag, made by the GOV.UK tag component, in the first row of a distribution that a publication check is outstanding for, and only that one', async () => {
      const { $ } = await open({
        checks: [
          ['DISTRIBUTION_LICENCE_REQUIRED', `distributions/${ids.bare}/licence`]
        ],
        document: distributionsDocument({
          distributions: [
            distribution({
              id: ids.api,
              attributes: { name: 'Example Movements API' },
              relationships: relationshipsOf()
            }),
            bareDistribution()
          ]
        })
      })

      const card = cardOf($, 'Example Bare Distribution')
      const tag = card.find('.govuk-tag')
      expect(normalise(tag.text())).toBe('Incomplete')
      expect(tag.is('strong.govuk-tag.govuk-tag--yellow')).toBe(true)
      expect(card.find('.govuk-summary-card__title .govuk-tag')).toHaveLength(0)
      const [first] = rowsOf($, card)
      expect([first.key, first.value, first.actions]).toEqual([
        'Status',
        'Incomplete',
        []
      ])
      expect(
        cardOf($, 'Example Movements API').find('.govuk-tag')
      ).toHaveLength(0)
    })

    test('Should keep the card title plain, so the hidden text of every link on an incomplete card is just the name', async () => {
      const { $ } = await open({
        checks: [
          ['DISTRIBUTION_LICENCE_REQUIRED', `distributions/${ids.bare}/licence`]
        ],
        document: distributionsDocument({
          distributions: [bareDistribution()]
        })
      })

      const card = cardOf($, 'Example Bare Distribution')
      expect(normalise(card.find('.govuk-summary-card__title').text())).toBe(
        'Example Bare Distribution'
      )
      const hidden = card
        .find(
          '.govuk-summary-card__actions .govuk-visually-hidden, .govuk-summary-list__actions .govuk-visually-hidden'
        )
        .toArray()
        .map((span) => normalise($(span).text()))
      expect(hidden.length).toBeGreaterThan(0)
      expect(hidden).toContain('distribution (Example Bare Distribution)')
      expect(hidden).toContain('name (Example Bare Distribution)')
      for (const text of hidden) {
        expect(text).not.toContain('Incomplete')
        expect(text).toMatch(/\(Example Bare Distribution\)$/)
      }
    })

    test('Should ask for the data asset with its distributions and data services, and for its publication checks', async () => {
      await open()

      const reads = backendRequests().filter(({ method }) => method === 'GET')
      const dataAssetRead = reads.find(
        ({ url }) => new URL(url).pathname === `/v1/data-assets/DA11115`
      )
      expect(new URL(dataAssetRead.url).searchParams.get('include')).toBe(
        'distributions,distributions.dataService'
      )
      expect(
        reads.some(({ url }) => new URL(url).pathname === checksPath)
      ).toBe(true)
    })
  })

  describe('Adding one', () => {
    test.each(['DRAFT', 'PUBLISHED'])(
      'Should offer "Add a distribution" on a %s data asset, as a button that leads to the page that adds one',
      async (state) => {
        const { $ } = await open({ document: distributionsDocument({ state }) })

        const button = $('main a.govuk-button')
        expect(normalise(button.text())).toBe('Add a distribution')
        expect(button.attr('href')).toBe(`${distributionsAddress}/add`)
        expect($('.govuk-inset-text')).toHaveLength(0)
      }
    )

    test('Should say there are none and how many are needed, and still offer to add one', async () => {
      const { $ } = await open({
        document: distributionsDocument({ distributions: [] })
      })

      expect(normalise($('main .govuk-body').first().text())).toBe(noneYet)
      expect($('.govuk-summary-card')).toHaveLength(0)
      expect(normalise($('main a.govuk-button').text())).toBe(
        'Add a distribution'
      )
    })
  })

  describe('A deprecated data asset (UQ13, BQ14)', () => {
    test('Should offer no "Add a distribution", and say why, but still let one of 2 or more be removed', async () => {
      const { $ } = await open({
        document: distributionsDocument({ state: 'DEPRECATED' })
      })

      expect($('main a.govuk-button')).toHaveLength(0)
      expect(normalise($('.govuk-inset-text').text())).toBe(cannotAdd)
      expect(
        cardActionsOf($, cardOf($, 'Example Movements API')).map(
          ([text]) => text
        )
      ).toEqual(['Remove distribution (Example Movements API)'])
    })

    test('Should offer no Remove for its only distribution, and say so', async () => {
      const { $ } = await open({
        document: distributionsDocument({
          state: 'DEPRECATED',
          distributions: [
            distribution({
              id: ids.api,
              attributes: { name: 'Example Movements API' },
              relationships: relationshipsOf()
            })
          ]
        })
      })

      expect($('main a.govuk-button')).toHaveLength(0)
      expect(normalise($('.govuk-inset-text').text())).toBe(cannotAddOrRemove)
      expect($('.govuk-summary-card__actions')).toHaveLength(0)
      // It can still be changed: it stays deprecated
      expect($('.govuk-summary-list__actions a').length).toBeGreaterThan(0)
    })

    test('Should have no warning, because catalogue users see a change at once and it is not taken out', async () => {
      const { $ } = await open({
        document: distributionsDocument({ state: 'DEPRECATED' })
      })

      expect($('.govuk-warning-text')).toHaveLength(0)
    })
  })

  describe('A retired data asset', () => {
    test('Should show the distributions with nothing to change, add or remove', async () => {
      const { response, $ } = await open({
        document: distributionsDocument({ state: 'RETIRED' })
      })

      expect(response.statusCode).toBe(statusCodes.ok)
      expect($('.govuk-summary-card')).toHaveLength(2)
      expect($('.govuk-summary-list__actions')).toHaveLength(0)
      expect($('.govuk-summary-card__actions')).toHaveLength(0)
      expect($('main a.govuk-button')).toHaveLength(0)
      expect($('.govuk-inset-text')).toHaveLength(0)
      expect($('.govuk-warning-text')).toHaveLength(0)
    })

    test('Should not say a distribution is needed to publish it, when it has none', async () => {
      const { $ } = await open({
        document: distributionsDocument({ state: 'RETIRED', distributions: [] })
      })

      expect(normalise($('main .govuk-body').first().text())).toBe(
        'There are no distributions for this data asset.'
      )
    })
  })

  describe('What changing one will do (UD15)', () => {
    test('Should warn on a published data asset, because every change to a distribution is material', async () => {
      const { $ } = await open({
        document: distributionsDocument({ state: 'PUBLISHED' })
      })

      expect(normalise($('.govuk-warning-text').text())).toBe(
        `! Warning ${takesItOut}`
      )
    })

    test('Should have no warning on a draft', async () => {
      const { $ } = await open()

      expect($('.govuk-warning-text')).toHaveLength(0)
    })
  })

  describe('The messages a save leaves', () => {
    test('Should show the "draft again" banner once, straight before the heading, and then forget it', async () => {
      const state = stubDistributionApi({
        document: distributionsDocument({ state: 'PUBLISHED' }),
        returnedToDraft: true
      })
      const browser = createBrowser(server)
      await browser.get(`${apiAddress}/remove`)
      await browser.post(`${apiAddress}/remove`, {
        revision: '3',
        confirm: 'yes'
      })

      const first = await browser.get(distributionsAddress)
      const second = await browser.get(distributionsAddress)

      expect(state.requests.map(({ method }) => method)).toEqual(['DELETE'])
      expect(
        normalise(first.$('.govuk-notification-banner__content').text())
      ).toBe(
        'Example Animal Movements is a draft again. Catalogue users cannot see it until you publish it again.'
      )
      expect(
        first.$('.govuk-notification-banner').nextAll('h1').length
      ).toBeGreaterThan(0)
      expect(second.$('.govuk-notification-banner')).toHaveLength(0)
    })
  })

  describe('Who may see it (UI-PAGES.md section 2)', () => {
    test('Should send someone who is not signed in to sign in', async () => {
      const { response } = await open({}, { auth: null })

      expect(response.statusCode).toBe(statusCodes.found)
      expect(response.headers.location).toContain('/auth/sign-in')
    })

    test.each([
      ['a catalogue user', ['CatalogueUser']],
      ['a data steward who does not manage this data asset', ['DataSteward']]
    ])('Should show "Page not found" to %s', async (_who, roles) => {
      const isManager = roles.includes('CatalogueUser')
      const { response } = await open({
        roles,
        document: distributionsDocument({
          permissions: isManager ? undefined : { canManage: false }
        })
      })

      expect(response.statusCode).toBe(statusCodes.notFound)
    })

    test('Should show "Page not found" for an identifier that is not one, without asking the API', async () => {
      stubDistributionApi()

      const { response } = await createBrowser(server).get(
        '/manage/data-assets/not-one/distributions'
      )

      expect(response.statusCode).toBe(statusCodes.notFound)
      expect(backendRequests().map(({ url }) => new URL(url).pathname)).toEqual(
        ['/v1/me']
      )
    })

    test('Should show "Page not found" when the API says there is no such data asset', async () => {
      const { response } = await open({
        overrides: {
          'GET /v1/data-assets/DA11115': () => apiError(404, 'NOT_FOUND')
        }
      })

      expect(response.statusCode).toBe(statusCodes.notFound)
    })
  })

  describe('Accessibility', () => {
    test.each([
      ['a draft with 2 complete distributions', {}],
      [
        'a published data asset, with the warning',
        { document: distributionsDocument({ state: 'PUBLISHED' }) }
      ],
      [
        'a distribution with answers missing, and its tag',
        {
          checks: [
            ['DISTRIBUTION_FORMAT_REQUIRED', `distributions/${ids.bare}`]
          ],
          document: distributionsDocument({
            distributions: [bareDistribution()]
          })
        }
      ],
      [
        'no distributions',
        { document: distributionsDocument({ distributions: [] }) }
      ],
      [
        'a deprecated data asset',
        { document: distributionsDocument({ state: 'DEPRECATED' }) }
      ],
      [
        'a retired data asset',
        { document: distributionsDocument({ state: 'RETIRED' }) }
      ]
    ])(
      'Should have no accessibility problem an automated check can find for %s',
      async (_name, options) => {
        const { response } = await open(options)

        await expectNoAccessibilityViolations(response.payload)
      }
    )
  })
})
