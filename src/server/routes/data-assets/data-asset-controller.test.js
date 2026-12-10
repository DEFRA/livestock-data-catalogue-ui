import { vi } from 'vitest'
import * as cheerio from 'cheerio'

import { statusCodes } from '#/server/common/constants/status-codes.js'
import { clearReferenceDataCache } from '#/server/common/helpers/catalogue-api/reference-data.js'
import { createServer } from '#/server/server.js'
import { expectNoAccessibilityViolations } from '#/test-helpers/axe.js'
import {
  backendRequests,
  jsonApiMediaType,
  stubBackend
} from '#/test-helpers/catalogue-api.js'
import {
  apiError,
  catalogueHandlers,
  errorAnswer,
  queryOf
} from '#/test-helpers/catalogue-stubs.js'
import {
  dataAssetDocument,
  dataAssetIdentifier,
  dataAssetPath,
  ids,
  includedRecord
} from '#/test-helpers/data-asset-fixtures.js'

const signedIn = {
  strategy: 'session',
  credentials: {
    id: '11111111-1111-1111-1111-111111111111',
    displayName: 'Test User',
    accessToken: 'fake-access-token'
  }
}
const serviceName = 'Livestock Data Catalogue'
const pageUrl = `/data-assets/${dataAssetIdentifier}`
const handlerKey = `GET ${dataAssetPath}`
const notFoundTitle = `Page not found – ${serviceName}`
const problemTitle = `Sorry, there is a problem with the service – ${serviceName}`

function normalise(text) {
  return text.replace(/\s+/g, ' ').trim()
}

function answerWith(document, status = statusCodes.ok) {
  return [
    JSON.stringify(document),
    {
      status,
      headers: { 'content-type': jsonApiMediaType, etag: '"7"' }
    }
  ]
}

function stubDataAsset(document = dataAssetDocument(), overrides = {}) {
  stubBackend(
    catalogueHandlers({
      [handlerKey]: () => answerWith(document),
      ...overrides
    })
  )
}

function isDataAssetCall({ url }) {
  return new URL(url).pathname.startsWith('/v1/data-assets')
}

describe('#dataAssetController', () => {
  let server
  let logged

  beforeAll(async () => {
    server = await createServer()
    server.ext('onRequest', (request, h) => {
      for (const level of ['info', 'warn', 'error']) {
        const original = request.logger[level].bind(request.logger)
        request.logger[level] = (...args) => {
          logged.push({ level, args })
          return original(...args)
        }
      }
      return h.continue
    })
    await server.initialize()
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  beforeEach(() => {
    logged = []
    clearReferenceDataCache()
    stubDataAsset()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  async function load(url = pageUrl, auth = signedIn) {
    const response = await server.inject({ method: 'GET', url, auth })
    return { response, $: cheerio.load(response.payload) }
  }

  /** The rows of the summary list under a heading, as [key, value] pairs. */
  function rowsUnder($, headingId) {
    return $(`#${headingId}`)
      .nextAll('dl.govuk-summary-list')
      .first()
      .children('.govuk-summary-list__row')
      .map((_index, row) => [
        [
          normalise($(row).children('.govuk-summary-list__key').text()),
          normalise($(row).children('.govuk-summary-list__value').text())
        ]
      ])
      .get()
  }

  function valueOf($, headingId, key) {
    return rowsUnder($, headingId).find(([name]) => name === key)?.[1]
  }

  function cardNamed($, name) {
    return $('.govuk-summary-card').filter(
      (_index, card) =>
        normalise($(card).find('.govuk-summary-card__title').text()) === name
    )
  }

  function cardRows($, name) {
    return cardNamed($, name)
      .find('.govuk-summary-list__row')
      .map((_index, row) => [
        [
          normalise($(row).children('.govuk-summary-list__key').text()),
          normalise($(row).children('.govuk-summary-list__value').text())
        ]
      ])
      .get()
  }

  function cardValue($, name, key) {
    return cardRows($, name).find(([rowKey]) => rowKey === key)?.[1]
  }

  describe('The page for someone who does not manage the data asset (journey 1 criteria 4, 5 and 10)', () => {
    test('Should have the title as the page title and the heading, with a Data asset caption', async () => {
      const { response, $ } = await load()

      expect(response.statusCode).toBe(statusCodes.ok)
      expect($('title').text()).toBe(
        `Example Animal Movements – ${serviceName}`
      )
      expect($('h1')).toHaveLength(1)
      expect(normalise($('h1').text())).toBe('Example Animal Movements')
      expect($('h1').hasClass('govuk-heading-xl')).toBe(true)
      expect(normalise($('.govuk-caption-xl').text())).toBe('Data asset')
      expect($('.govuk-caption-xl').next('h1')).toHaveLength(1)
    })

    test('Should have breadcrumbs to Home and Data assets, collapsing on small screens, before the main content', async () => {
      const { $ } = await load()
      const breadcrumbs = $('.govuk-breadcrumbs')

      expect(breadcrumbs).toHaveLength(1)
      expect(
        breadcrumbs.hasClass('govuk-breadcrumbs--collapse-on-mobile')
      ).toBe(true)
      expect(
        breadcrumbs
          .find('a')
          .map((_index, link) => [
            [normalise($(link).text()), $(link).attr('href')]
          ])
          .get()
      ).toEqual([
        ['Home', '/'],
        ['Data assets', '/data-assets']
      ])
      expect(breadcrumbs.closest('main')).toHaveLength(0)
    })

    test('Should show the description as lead text, and a contents list that links to every section', async () => {
      const { $ } = await load()
      const nav = $('nav[aria-labelledby="contents-heading"]')

      expect(normalise($('main p.govuk-body-l').text())).toBe(
        'Example movements of cattle, sheep, goats and pigs between holdings'
      )
      expect(normalise(nav.find('h2').text())).toBe('Contents')
      expect(nav.find('h2').hasClass('govuk-heading-s')).toBe(true)
      const links = nav
        .find('a')
        .map((_index, link) => [
          [normalise($(link).text()), $(link).attr('href')]
        ])
        .get()
      expect(links).toEqual([
        ['About this data asset', '#about'],
        ['Coverage and dates', '#coverage'],
        ['Responsibility', '#responsibility'],
        ['Access and use', '#access'],
        ['Ways to get this data', '#ways-to-get-this-data']
      ])
      for (const [, href] of links) {
        expect($(href)).toHaveLength(1)
        expect($(href).is('h2.govuk-heading-m')).toBe(true)
      }
    })

    test('Should show About this data asset with names, never codes, and the keywords (criterion 10)', async () => {
      const { $ } = await load()

      expect(rowsUnder($, 'about')).toEqual([
        ['Data asset type', 'Master Data'],
        ['Domain', 'Animal'],
        ['Categories', 'Animal Movement Animal Health'],
        ['Keywords', 'Movement Symudiad'],
        ['Identifier', 'DA11111'],
        ['Version', '2.1']
      ])
    })

    test('Should show Coverage and dates', async () => {
      const { $ } = await load()

      expect(rowsUnder($, 'coverage')).toEqual([
        ['Jurisdictions', 'England Wales'],
        ['Spatial coverage', 'England and Wales'],
        ['Time period', '1 January 2020 to 30 June 2026'],
        ['Valid from', '1 February 2026'],
        ['Valid to', '31 December 2030'],
        ['Update frequency', 'Daily'],
        ['Created', '15 January 2026'],
        ['Accepted', '1 September 2026'],
        ['Last updated', '1 October 2026'],
        ['Metadata last updated', '20 November 2026'],
        ['Last reviewed', '20 November 2026 by Example Reviewer'],
        ['Next review', '20 November 2027']
      ])
    })

    test('Should show Responsibility with the owning organisation and delivery group as links to their searches, and people with their organisation and email address (criterion 11)', async () => {
      const { $ } = await load()
      const rows = rowsUnder($, 'responsibility')
      const links = $('#responsibility')
        .nextAll('dl')
        .first()
        .find('a')
        .map((_index, link) => [
          [normalise($(link).text()), $(link).attr('href')]
        ])
        .get()

      expect(rows).toEqual([
        ['Owning organisation', 'Example Agency'],
        ['Delivery group', 'Example Delivery Group'],
        [
          'Data owner',
          'Example Owner, Example Agency example.owner@example.gov.uk'
        ],
        [
          'Data stewards',
          'Example Steward, Example Agency example.steward@example.gov.uk'
        ],
        ['Data custodian', 'Example Custodian Agency']
      ])
      expect(links).toEqual([
        ['Example Agency', `/data-assets?organisation=${ids.agency}`],
        [
          'Example Delivery Group',
          `/data-assets?delivery-group=${ids.deliveryGroup}`
        ],
        ['example.owner@example.gov.uk', 'mailto:example.owner@example.gov.uk'],
        [
          'example.steward@example.gov.uk',
          'mailto:example.steward@example.gov.uk'
        ]
      ])
    })

    test('Should show Access and use, with the security classification and retention period from the information asset (criterion 12)', async () => {
      const { $ } = await load()

      expect(rowsUnder($, 'access')).toEqual([
        [
          'Access rights',
          'Available to Defra group staff who need it for their work'
        ],
        [
          'Provenance',
          'Collected from example movement reports made by keepers'
        ],
        ['Creator', 'Example Creator'],
        [
          'Security classification',
          'OFFICIAL From the information asset Example Information Asset'
        ],
        [
          'Retention period',
          'Kept for 7 years after the last change From the information asset Example Information Asset'
        ],
        ['Lifecycle state', 'Active']
      ])
    })

    test('Should show the summary lists with no actions, because nobody changes a data asset here', async () => {
      const { $ } = await load()

      expect($('.govuk-summary-list__actions')).toHaveLength(0)
      expect($('.govuk-summary-card__actions')).toHaveLength(0)
      expect($('.govuk-summary-list a:contains("Change")')).toHaveLength(0)
    })

    test('Should show no code in place of a name anywhere on the page', async () => {
      const { response } = await load()

      for (const code of [
        'MASTER_DATA',
        'REST_API',
        'EVENT_STREAM',
        'EVENT_BUS',
        'OAUTH2',
        'NOT_APPLICABLE',
        'GB-ENG',
        'GB-WLS',
        'DATA_STEWARD',
        'DATA_OWNER',
        'DERIVED_FROM',
        'PUBLISHED',
        'IN_DEVELOPMENT'
      ]) {
        expect(response.payload).not.toContain(code)
      }
    })

    test('Should not show Manage this data asset', async () => {
      const { $ } = await load()

      expect($('main a[href^="/manage/"]')).toHaveLength(0)
      expect(normalise($('main').text())).not.toContain(
        'Manage this data asset'
      )
    })

    test('Should have no problems axe can find', async () => {
      const { response } = await load()

      await expectNoAccessibilityViolations(response.payload)
    })
  })

  describe('Distributions (journey 1 criteria 13 and 14)', () => {
    test('Should show Ways to get this data with a summary card for each distribution, its name as a level 3 heading', async () => {
      const { $ } = await load()

      expect(normalise($('#ways-to-get-this-data').text())).toBe(
        'Ways to get this data'
      )
      expect(
        $('.govuk-summary-card__title')
          .map((_index, title) => normalise($(title).text()))
          .get()
      ).toEqual(['Example Movements API', 'Example Movements Events'])
      expect($('.govuk-summary-card__title').is('h3')).toBe(true)
    })

    test('Should show each distribution with its type, access method, format and media type, authentication, licence, version, data service, links and size', async () => {
      const { $ } = await load()

      expect(cardRows($, 'Example Movements API')).toEqual([
        ['Description', 'Movements as JSON over HTTPS'],
        ['Type', 'API'],
        ['Access method', 'REST API'],
        ['Format', 'JSON (application/json)'],
        ['Authentication', 'OAuth 2.0'],
        ['Licence', 'Open Government Licence 3.0'],
        ['Version', '2.0'],
        ['Data service', 'Example Movements Service'],
        ['Access link', 'https://api.example.gov.uk/movements'],
        ['Download link', 'https://data.example.gov.uk/movements.json'],
        ['Size', '2.5 MB']
      ])
    })

    test('Should link the licence to its address, and https access and download addresses', async () => {
      const { $ } = await load()
      const links = cardNamed($, 'Example Movements API')
        .find('a')
        .map((_index, link) => [
          [normalise($(link).text()), $(link).attr('href')]
        ])
        .get()

      expect(links).toEqual([
        [
          'Open Government Licence 3.0',
          'https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/'
        ],
        [
          'https://api.example.gov.uk/movements',
          'https://api.example.gov.uk/movements'
        ],
        [
          'https://data.example.gov.uk/movements.json',
          'https://data.example.gov.uk/movements.json'
        ]
      ])
    })

    test('Should show an event stream with its broker as text, never a link, its topic, and an http address as text', async () => {
      const { $ } = await load()
      const card = cardNamed($, 'Example Movements Events')

      expect(cardRows($, 'Example Movements Events')).toEqual([
        ['Description', 'Movement events as they happen'],
        ['Type', 'Event Stream'],
        ['Access method', 'Event Bus'],
        ['Format', 'CSV (text/csv)'],
        ['Authentication', 'None'],
        ['Licence', 'Not applicable'],
        ['Access link', 'http://events.example.gov.uk/guide'],
        ['Broker', 'amqps://broker.example.gov.uk:5671'],
        ['Topic', 'example.movements']
      ])
      expect(card.find('a')).toHaveLength(0)
    })

    test.each([
      ['an http address', 'http://api.example.gov.uk/movements'],
      ['a javascript address', 'javascript:alert(1)'],
      ['an address with a user name', 'https://example.gov.uk@other.example/'],
      ['a data address', 'data:text/html,<b>x</b>'],
      ['a broker address', 'kafka://broker.example.gov.uk:9092']
    ])('Should show %s as text, with no link', async (_scenario, address) => {
      const document = dataAssetDocument()
      const distribution = includedRecord(
        document,
        'distributions',
        ids.apiDistribution
      )
      distribution.attributes.accessReference = address
      distribution.attributes.downloadReference = address
      stubDataAsset(document)

      const { response, $ } = await load()

      expect(cardValue($, 'Example Movements API', 'Access link')).toBe(address)
      expect(cardValue($, 'Example Movements API', 'Download link')).toBe(
        address
      )
      expect(response.payload).not.toContain(`href="${address}"`)
      expect(response.payload).not.toContain('href="javascript')
      expect(response.payload).not.toContain('href="data:')
    })

    test('Should show a licence with no https reference as text, and one with no version by its name', async () => {
      stubBackend(
        catalogueHandlers({
          [handlerKey]: () => answerWith(dataAssetDocument()),
          'GET /v1/licences': () => [
            JSON.stringify({
              data: [
                {
                  type: 'licences',
                  id: 'OGL',
                  attributes: {
                    code: 'OGL',
                    name: 'Open Government Licence',
                    reference: 'http://www.example.gov.uk/licence'
                  }
                }
              ]
            }),
            {
              status: 200,
              headers: {
                'content-type': jsonApiMediaType,
                'cache-control': 'public, max-age=300'
              }
            }
          ]
        })
      )

      const { $ } = await load()

      expect(cardValue($, 'Example Movements API', 'Licence')).toBe(
        'Open Government Licence'
      )
      expect(
        cardNamed($, 'Example Movements API').find('a[href*="licence"]')
      ).toHaveLength(0)
    })

    test('Should leave out a row with no value, and show a size in bytes up to 999', async () => {
      const document = dataAssetDocument()
      const distribution = includedRecord(
        document,
        'distributions',
        ids.apiDistribution
      )
      delete distribution.attributes.description
      delete distribution.attributes.downloadReference
      delete distribution.relationships.dataService.data
      distribution.relationships.dataService = { data: null }
      distribution.attributes.byteSizeQuantity = 999
      stubDataAsset(document)

      const { $ } = await load()
      const keys = cardRows($, 'Example Movements API').map(([key]) => key)

      expect(keys).not.toContain('Description')
      expect(keys).not.toContain('Download link')
      expect(keys).not.toContain('Data service')
      expect(cardValue($, 'Example Movements API', 'Size')).toBe('999 bytes')
    })

    test('Should show a data service that has no address by its title alone, with no empty link', async () => {
      const document = dataAssetDocument()
      delete includedRecord(document, 'dataServices', ids.dataService)
        .attributes.endpointReference
      stubDataAsset(document)

      const { response, $ } = await load()

      expect(cardValue($, 'Example Movements API', 'Data service')).toBe(
        'Example Movements Service'
      )
      expect(
        cardNamed($, 'Example Movements API').find('a[href=""]')
      ).toHaveLength(0)
      expect(response.statusCode).toBe(statusCodes.ok)
      await expectNoAccessibilityViolations(response.payload)
    })

    test('Should show no Ways to get this data heading when there are no distributions', async () => {
      const document = dataAssetDocument()
      document.data.relationships.distributions = { data: [] }
      stubDataAsset(document)

      const { $ } = await load()

      expect($('#ways-to-get-this-data')).toHaveLength(0)
      expect($('a[href="#ways-to-get-this-data"]')).toHaveLength(0)
    })

    test('Should name a distribution that has no name Distribution, rather than show an empty card heading', async () => {
      const document = dataAssetDocument()
      delete includedRecord(document, 'distributions', ids.streamDistribution)
        .attributes.name
      stubDataAsset(document)

      const { $ } = await load()

      expect(cardNamed($, 'Distribution')).toHaveLength(1)
    })

    test('Should have no problems axe can find', async () => {
      const { response } = await load()

      await expectNoAccessibilityViolations(response.payload)
    })
  })

  describe('Keywords in other languages (WCAG 3.1.2)', () => {
    test('Should mark a Welsh keyword with lang="cy", and leave English keywords unmarked', async () => {
      const { $ } = await load()
      const keywords = $('#about')
        .nextAll('dl')
        .first()
        .find('.govuk-summary-list__row')
        .filter(
          (_index, row) =>
            normalise($(row).children('dt').text()) === 'Keywords'
        )
        .find('li')

      expect(
        keywords
          .map((_index, item) => [
            [normalise($(item).text()), $(item).attr('lang') ?? null]
          ])
          .get()
      ).toEqual([
        ['Movement', null],
        ['Symudiad', 'cy']
      ])
    })

    test.each(['gd', 'ga'])(
      'Should mark a keyword in language %s with that language',
      async (code) => {
        const document = dataAssetDocument()
        includedRecord(
          document,
          'keywords',
          ids.welshKeyword
        ).attributes.languageCode = code
        stubDataAsset(document)

        const { $ } = await load()

        expect($(`li[lang="${code}"]`).text()).toBe('Symudiad')
      }
    )

    test.each([
      'x" onmouseover="alert(1)',
      'cy cy',
      '<b>',
      '',
      'c',
      'english-language-tag-too-long-1234',
      'cy-',
      'cy-abcdefghi'
    ])(
      'Should leave a keyword unmarked when its language tag is %j, never writing it into lang',
      async (languageCode) => {
        const document = dataAssetDocument()
        includedRecord(
          document,
          'keywords',
          ids.welshKeyword
        ).attributes.languageCode = languageCode
        stubDataAsset(document)

        const { response, $ } = await load()

        expect(response.statusCode).toBe(statusCodes.ok)
        expect($('li[lang]')).toHaveLength(0)
        expect(response.payload).not.toContain('onmouseover')
      }
    )

    test('Should mark a keyword with a language tag that has a region or script', async () => {
      const document = dataAssetDocument()
      includedRecord(
        document,
        'keywords',
        ids.welshKeyword
      ).attributes.languageCode = 'cy-GB'
      stubDataAsset(document)

      const { $ } = await load()

      expect($('li[lang="cy-GB"]').text()).toBe('Symudiad')
    })

    test('Should show the problem page when a value the page would write into markup is longer than the contract allows', async () => {
      const document = dataAssetDocument()
      includedRecord(document, 'keywords', ids.keyword).attributes.name =
        'a'.repeat(201)
      stubDataAsset(document)

      const { response } = await load()

      expect(response.statusCode).toBe(statusCodes.badGateway)
    })

    test('Should leave a keyword with no language unmarked', async () => {
      const document = dataAssetDocument()
      delete includedRecord(document, 'keywords', ids.welshKeyword).attributes
        .languageCode
      stubDataAsset(document)

      const { $ } = await load()

      expect($('li[lang]')).toHaveLength(0)
    })
  })

  describe('People (journey 1 criterion 11)', () => {
    test('Should show only the current Data Owner, Data Stewards and Data Custodians to a manager, whose answer also holds previous, future and withdrawn ones', async () => {
      const document = dataAssetDocument({ canManage: true })
      const previous = {
        type: 'dataAssetCustodians',
        id: '00000000-0000-4000-8000-000000000802',
        attributes: {
          effectiveFromDate: '2020-01-01',
          effectiveToDate: '2021-01-01',
          withdrawnFlag: false
        },
        relationships: {
          organisation: {
            data: { type: 'organisations', id: ids.agency }
          }
        }
      }
      document.included.push(previous)
      document.data.relationships.custodians.data.push({
        type: previous.type,
        id: previous.id
      })
      stubDataAsset(document)

      const { response, $ } = await load()

      expect(valueOf($, 'responsibility', 'Data stewards')).toBe(
        'Example Steward, Example Agency example.steward@example.gov.uk'
      )
      expect(valueOf($, 'responsibility', 'Data owner')).toBe(
        'Example Owner, Example Agency example.owner@example.gov.uk'
      )
      expect(valueOf($, 'responsibility', 'Data custodian')).toBe(
        'Example Custodian Agency'
      )
      expect(response.payload).not.toContain('Example Previous Steward')
      expect(response.payload).not.toContain('Example Future Steward')
    })

    test('Should leave out the data owner and data steward rows of a data asset that has no one responsible, and still pass the accessibility checks', async () => {
      const document = dataAssetDocument()
      document.data.relationships.governanceAssignments = { data: [] }
      document.included = document.included.filter(
        ({ type }) => type !== 'dataAssetGovernanceAssignments'
      )
      stubDataAsset(document)

      const { response, $ } = await load()

      expect(response.statusCode).toBe(statusCodes.ok)
      const keys = rowsUnder($, 'responsibility').map(([key]) => key)
      expect(keys).not.toContain('Data owner')
      expect(keys).not.toContain('Data stewards')
      expect(keys).not.toContain('Data steward')
      await expectNoAccessibilityViolations(response.payload)
    })

    test('Should show several current stewards and custodians as lists, with the plural row names', async () => {
      const document = dataAssetDocument()
      const second = {
        type: 'dataAssetCustodians',
        id: '00000000-0000-4000-8000-000000000803',
        attributes: { effectiveFromDate: '2026-01-15', withdrawnFlag: false },
        relationships: {
          organisation: { data: { type: 'organisations', id: ids.agency } }
        }
      }
      document.included.push(second, {
        type: 'dataAssetGovernanceAssignments',
        id: '00000000-0000-4000-8000-000000000706',
        attributes: { effectiveFromDate: '2026-01-15', withdrawnFlag: false },
        relationships: {
          person: { data: { type: 'people', id: ids.futureSteward } },
          governanceRole: {
            data: { type: 'dataAssetGovernanceRoles', id: 'DATA_STEWARD' }
          }
        }
      })
      document.data.relationships.custodians.data.push({
        type: second.type,
        id: second.id
      })
      document.data.relationships.governanceAssignments.data.push({
        type: 'dataAssetGovernanceAssignments',
        id: '00000000-0000-4000-8000-000000000706'
      })
      stubDataAsset(document)

      const { $ } = await load()

      expect(valueOf($, 'responsibility', 'Data stewards')).toBe(
        'Example Steward, Example Agency example.steward@example.gov.uk Example Future Steward, Example Agency example.future@example.gov.uk'
      )
      expect(valueOf($, 'responsibility', 'Data custodians')).toBe(
        'Example Custodian Agency Example Agency'
      )
      expect(valueOf($, 'responsibility', 'Data custodian')).toBeUndefined()
    })

    test('Should say Name not available, with no email address, when the directory could not be reached', async () => {
      const document = dataAssetDocument()
      const owner = includedRecord(document, 'people', ids.owner)
      owner.attributes = { name: null, emailAddressReference: null }
      owner.meta.directoryStatus = 'unavailable'
      stubDataAsset(document)

      const { $ } = await load()

      expect(valueOf($, 'responsibility', 'Data owner')).toBe(
        'Name not available, Example Agency'
      )
      expect($('a[href*="example.owner"]')).toHaveLength(0)
    })

    test('Should say No longer in Microsoft Entra ID when the person has left', async () => {
      const document = dataAssetDocument()
      const steward = includedRecord(document, 'people', ids.steward)
      steward.attributes = { name: null, emailAddressReference: null }
      steward.meta.directoryStatus = 'notFound'
      stubDataAsset(document)

      const { $ } = await load()

      expect(valueOf($, 'responsibility', 'Data stewards')).toBe(
        'No longer in Microsoft Entra ID, Example Agency'
      )
    })

    test('Should say Name not available when the directory found a person but gave no name', async () => {
      const document = dataAssetDocument()
      const owner = includedRecord(document, 'people', ids.owner)
      owner.attributes.name = null
      stubDataAsset(document)

      const { $ } = await load()

      expect(valueOf($, 'responsibility', 'Data owner')).toBe(
        'Name not available, Example Agency'
      )
    })

    test('Should show the creator, and the reviewer after the date, by name only', async () => {
      const { $ } = await load()

      expect(valueOf($, 'access', 'Creator')).toBe('Example Creator')
      expect(valueOf($, 'coverage', 'Last reviewed')).toBe(
        '20 November 2026 by Example Reviewer'
      )
    })

    test.each([
      [
        'the directory could not be reached',
        'unavailable',
        'Name not available'
      ],
      ['the person has left', 'notFound', 'No longer in Microsoft Entra ID']
    ])(
      'Should say who reviewed it by the directory’s wording when %s',
      async (_scenario, status, wording) => {
        const document = dataAssetDocument()
        const reviewer = includedRecord(document, 'people', ids.reviewer)
        reviewer.attributes = {}
        reviewer.meta.directoryStatus = status
        stubDataAsset(document)

        const { $ } = await load()

        expect(valueOf($, 'coverage', 'Last reviewed')).toBe(
          `20 November 2026 by ${wording}`
        )
      }
    )

    test('Should show the date alone when the last reviewer is not included, and say so for a creator the directory could not find', async () => {
      const document = dataAssetDocument()
      document.included = document.included.filter(
        ({ id }) => id !== ids.reviewer
      )
      const creator = includedRecord(document, 'people', ids.creator)
      creator.attributes = {}
      creator.meta.directoryStatus = 'notFound'
      stubDataAsset(document)

      const { $ } = await load()

      expect(valueOf($, 'coverage', 'Last reviewed')).toBe('20 November 2026')
      expect(valueOf($, 'access', 'Creator')).toBe(
        'No longer in Microsoft Entra ID'
      )
    })

    test('Should leave out Last reviewed when there is no review date, whoever reviewed it', async () => {
      const document = dataAssetDocument()
      delete document.data.attributes.lastReviewedDate
      stubDataAsset(document)

      const { $ } = await load()

      expect(rowsUnder($, 'coverage').map(([key]) => key)).not.toContain(
        'Last reviewed'
      )
    })

    test('Should show a person who is both the creator and a steward once, as the contact the API gives', async () => {
      const document = dataAssetDocument()
      document.data.relationships.creator.data.id = ids.steward
      document.included = document.included.filter(
        ({ id }) => id !== ids.creator
      )
      stubDataAsset(document)

      const { $ } = await load()

      expect(valueOf($, 'access', 'Creator')).toBe('Example Steward')
    })

    test('Should leave a person without a link when the email address is not one, and never link anything but a mailto', async () => {
      const document = dataAssetDocument()
      includedRecord(
        document,
        'people',
        ids.owner
      ).attributes.emailAddressReference = 'not an address'
      includedRecord(
        document,
        'people',
        ids.steward
      ).attributes.emailAddressReference = 'a?b&c#d@example.gov.uk'
      stubDataAsset(document)

      const { response, $ } = await load()
      const mailtos = $('a[href^="mailto:"]')
        .map((_index, link) => $(link).attr('href'))
        .get()

      expect(valueOf($, 'responsibility', 'Data owner')).toBe(
        'Example Owner, Example Agency'
      )
      expect(mailtos).toEqual(['mailto:a%3Fb%26c%23d@example.gov.uk'])
      expect(response.payload).not.toContain('not an address')
    })

    test('Should leave out the organisation of a person when the list of organisations does not have it', async () => {
      stubBackend(
        catalogueHandlers({
          [handlerKey]: () => answerWith(dataAssetDocument()),
          'GET /v1/organisations': () => [
            JSON.stringify({
              data: [
                {
                  type: 'organisations',
                  id: ids.custodianAgency,
                  attributes: { name: 'Example Custodian Agency' }
                }
              ],
              links: { next: null }
            }),
            { status: 200, headers: { 'content-type': jsonApiMediaType } }
          ]
        })
      )

      const { $ } = await load()

      expect(valueOf($, 'responsibility', 'Data owner')).toBe(
        'Example Owner example.owner@example.gov.uk'
      )
      expect(valueOf($, 'responsibility', 'Owning organisation')).toBe(
        'Example Agency'
      )
    })

    test('Should never ask for the approver, who only managers are given, and never show one', async () => {
      const { response } = await load()
      const query = queryOf(backendRequests().find(isDataAssetCall))

      expect(query.get('include')).not.toContain('approvedBy')
      expect(response.payload).not.toMatch(/approv/i)
    })
  })

  describe('Rows and dates', () => {
    test('Should say No end date when there is no valid to date', async () => {
      const document = dataAssetDocument()
      delete document.data.attributes.validToDate
      stubDataAsset(document)

      const { $ } = await load()

      expect(valueOf($, 'coverage', 'Valid to')).toBe('No end date')
    })

    test.each([
      [
        'only a start',
        { coverageStartDate: '2020-01-01' },
        'From 1 January 2020'
      ],
      ['only an end', { coverageEndDate: '2026-06-30' }, 'Until 30 June 2026'],
      ['neither', {}, undefined]
    ])(
      'Should show a time period with %s',
      async (_scenario, attributes, expected) => {
        const document = dataAssetDocument()
        delete document.data.attributes.coverageStartDate
        delete document.data.attributes.coverageEndDate
        Object.assign(document.data.attributes, attributes)
        stubDataAsset(document)

        const { $ } = await load()

        expect(valueOf($, 'coverage', 'Time period')).toBe(expected)
      }
    )

    test('Should leave out every row with no value, and a section with no rows', async () => {
      const document = dataAssetDocument()
      for (const name of [
        'accessRightsDescription',
        'provenanceDescription',
        'spatialCoverageDescription',
        'versionNumber',
        'lastReviewedDate',
        'nextReviewDate'
      ]) {
        delete document.data.attributes[name]
      }
      for (const name of [
        'creator',
        'informationAsset',
        'lifecycleState',
        'updateFrequency',
        'lastReviewedBy'
      ]) {
        document.data.relationships[name] = { data: null }
      }
      stubDataAsset(document)

      const { $ } = await load()

      expect(rowsUnder($, 'access')).toEqual([])
      expect($('#access')).toHaveLength(0)
      expect($('a[href="#access"]')).toHaveLength(0)
      expect(rowsUnder($, 'about').map(([key]) => key)).not.toContain('Version')
      expect(rowsUnder($, 'coverage').map(([key]) => key)).not.toEqual(
        expect.arrayContaining(['Spatial coverage', 'Next review'])
      )
    })

    test('Should leave out a date that is not a real date rather than fail', async () => {
      const document = dataAssetDocument()
      document.data.attributes.acceptanceDate = '2026-02-30'
      stubDataAsset(document)

      const { response, $ } = await load()

      expect(response.statusCode).toBe(statusCodes.ok)
      expect(rowsUnder($, 'coverage').map(([key]) => key)).not.toContain(
        'Accepted'
      )
    })

    test('Should show nothing for a code the lists cannot name, never the code', async () => {
      const document = dataAssetDocument()
      document.data.relationships.domain.data.id = 'UNLISTED_DOMAIN'
      document.data.relationships.categories.data = [
        { type: 'categories', id: 'UNLISTED_CATEGORY' },
        { type: 'categories', id: 'MOVEMENT' }
      ]
      stubDataAsset(document)

      const { response, $ } = await load()

      expect(rowsUnder($, 'about').map(([key]) => key)).not.toContain('Domain')
      expect(valueOf($, 'about', 'Categories')).toBe('Animal Movement')
      expect(response.payload).not.toContain('UNLISTED')
    })

    test('Should show a data asset with only a title and an organisation, and leave the rest out', async () => {
      const document = dataAssetDocument()
      document.data.attributes = { titleName: 'Example Minimal Data Asset' }
      document.data.relationships = {
        publicationState: {
          data: { type: 'publicationStates', id: 'PUBLISHED' }
        },
        organisation: {
          data: { type: 'organisations', id: ids.agency }
        }
      }
      document.included = document.included.filter(
        ({ type }) => type === 'organisations'
      )
      stubDataAsset(document)

      const { response, $ } = await load()

      expect(response.statusCode).toBe(statusCodes.ok)
      expect($('main p.govuk-body-l')).toHaveLength(0)
      expect($('.govuk-summary-card')).toHaveLength(0)
      expect($('.app-related-items')).toHaveLength(0)
      expect(rowsUnder($, 'responsibility')).toEqual([
        ['Owning organisation', 'Example Agency']
      ])
      await expectNoAccessibilityViolations(response.payload)
    })
  })

  describe('Related data assets and resources (journey 1 criteria 5 and 15)', () => {
    function relatedLinks($) {
      return $('.app-related-items h3')
        .map((_index, heading) => [
          [
            normalise($(heading).text()),
            $(heading)
              .next('ul')
              .find('a')
              .map((_i, link) => [
                [normalise($(link).text()), $(link).attr('href')]
              ])
              .get()
          ]
        ])
        .get()
    }

    test('Should group the related data assets and resources by how they relate, in an aside with its own heading', async () => {
      const { $ } = await load()
      const aside = $('aside.app-related-items')

      expect(aside).toHaveLength(1)
      expect(aside.closest('.govuk-grid-column-one-third')).toHaveLength(1)
      expect(normalise(aside.find('h2').text())).toBe(
        'Related data assets and resources'
      )
      expect(aside.attr('aria-labelledby')).toBe(aside.find('h2').attr('id'))
      expect(relatedLinks($)).toEqual([
        [
          'Derived from',
          [
            ['Example Source Data', '/data-assets/DA11112'],
            ['Collection guidance', 'https://www.example.gov.uk/guidance']
          ]
        ]
      ])
    })

    test('Should show only published and deprecated data assets, even to a manager whose answer holds a draft and one it cannot see', async () => {
      stubDataAsset(dataAssetDocument({ canManage: true }))

      const { response, $ } = await load()

      expect(relatedLinks($)[0][1].map(([title]) => title)).toEqual([
        'Example Source Data',
        'Collection guidance'
      ])
      expect(response.payload).not.toContain('Example Hidden Draft')
      expect(response.payload).not.toContain('DA11114')
      expect(response.payload).not.toContain('DA11115')
    })

    test('Should show a deprecated related data asset, and leave out a retired one', async () => {
      const document = dataAssetDocument()
      includedRecord(
        document,
        'dataAssets',
        'DA11112'
      ).relationships.publicationState.data.id = 'DEPRECATED'
      includedRecord(
        document,
        'dataAssets',
        'DA11114'
      ).relationships.publicationState.data.id = 'RETIRED'
      stubDataAsset(document)

      const { $ } = await load()

      expect(relatedLinks($)[0][1].map(([title]) => title)).toContain(
        'Example Source Data'
      )
      expect($('.app-related-items').text()).not.toContain(
        'Example Hidden Draft'
      )
    })

    test('Should leave out an external address that is not https', async () => {
      const { response } = await load()

      expect(response.payload).not.toContain('http://www.example.gov.uk/plain')
    })

    test('Should link an external resource by its address when it has no description', async () => {
      const document = dataAssetDocument()
      delete includedRecord(
        document,
        'dataAssetRelationships',
        '00000000-0000-4000-8000-000000000902'
      ).attributes.description
      stubDataAsset(document)

      const { $ } = await load()

      expect(relatedLinks($)[0][1]).toContainEqual([
        'https://www.example.gov.uk/guidance',
        'https://www.example.gov.uk/guidance'
      ])
    })

    test('Should leave out a relationship whose type the list does not have, and show no aside when nothing is left', async () => {
      const document = dataAssetDocument()
      document.data.relationships.dataAssetRelationships.data = []
      stubDataAsset(document)

      const { $ } = await load()

      expect($('.app-related-items')).toHaveLength(0)
      expect($('.govuk-grid-column-one-third')).toHaveLength(0)
    })

    test('Should put each relationship type under its own heading, in the order of the types list', async () => {
      const document = dataAssetDocument()
      const replaced = {
        type: 'dataAssetRelationships',
        id: '00000000-0000-4000-8000-000000000910',
        attributes: { targetResourceIdentifier: 'DA11113' },
        relationships: {
          relationshipType: {
            data: { type: 'relationshipTypes', id: 'REPLACED_BY' }
          },
          target: { data: { type: 'dataAssets', id: 'DA11113' } }
        }
      }
      document.included.push(replaced, {
        type: 'dataAssets',
        id: 'DA11113',
        attributes: { titleName: 'Example Replacement' },
        relationships: {
          publicationState: {
            data: { type: 'publicationStates', id: 'PUBLISHED' }
          }
        }
      })
      document.data.relationships.dataAssetRelationships.data.unshift({
        type: replaced.type,
        id: replaced.id
      })
      stubDataAsset(document)

      const { $ } = await load()

      expect(relatedLinks($).map(([heading]) => heading)).toEqual([
        'Derived from',
        'Replaced by'
      ])
    })
  })

  describe('A deprecated data asset (journey 1 criterion 6)', () => {
    function deprecatedDocument(replacementState) {
      const document = dataAssetDocument({ state: 'DEPRECATED' })
      if (replacementState) {
        const relationshipId = '00000000-0000-4000-8000-000000000910'
        document.included.push(
          {
            type: 'dataAssetRelationships',
            id: relationshipId,
            attributes: { targetResourceIdentifier: 'DA11113' },
            relationships: {
              relationshipType: {
                data: { type: 'relationshipTypes', id: 'REPLACED_BY' }
              },
              target: { data: { type: 'dataAssets', id: 'DA11113' } }
            }
          },
          {
            type: 'dataAssets',
            id: 'DA11113',
            attributes: { titleName: 'Example Replacement' },
            relationships: {
              publicationState: {
                data: { type: 'publicationStates', id: replacementState }
              }
            }
          }
        )
        document.data.relationships.dataAssetRelationships.data.push({
          type: 'dataAssetRelationships',
          id: relationshipId
        })
      }
      return document
    }

    test('Should show a yellow Deprecated tag and a warning that links to the replacement', async () => {
      stubDataAsset(deprecatedDocument('PUBLISHED'))

      const { $ } = await load()
      const warning = $('.govuk-warning-text')

      expect(normalise($('main .govuk-tag').first().text())).toBe('Deprecated')
      expect($('main .govuk-tag').first().hasClass('govuk-tag--yellow')).toBe(
        true
      )
      expect(normalise(warning.find('.govuk-warning-text__text').text())).toBe(
        'Warning This data asset is being replaced. Use Example Replacement instead.'
      )
      expect(warning.find('a').attr('href')).toBe('/data-assets/DA11113')
    })

    test('Should show a replacement’s title as text, never as markup', async () => {
      const document = deprecatedDocument('PUBLISHED')
      includedRecord(document, 'dataAssets', 'DA11113').attributes.titleName =
        '<img src=x onerror=alert(1)>'
      stubDataAsset(document)

      const { response, $ } = await load()

      expect(response.payload).not.toContain('<img src=x')
      expect($('.govuk-warning-text a').text()).toBe(
        '<img src=x onerror=alert(1)>'
      )
    })

    test.each([
      ['there is none', undefined],
      ['it is a draft', 'DRAFT'],
      ['it is retired', 'RETIRED']
    ])(
      'Should say it is being replaced, with no link, when %s',
      async (_scenario, state) => {
        stubDataAsset(deprecatedDocument(state))

        const { response, $ } = await load()
        const warning = $('.govuk-warning-text')

        expect(
          normalise(warning.find('.govuk-warning-text__text').text())
        ).toBe('Warning This data asset is being replaced.')
        expect(warning.find('a')).toHaveLength(0)
        expect(response.payload).not.toContain('Example Replacement')
      }
    )

    test('Should show no tag and no warning for a published data asset', async () => {
      const { $ } = await load()

      expect($('main .govuk-tag')).toHaveLength(0)
      expect($('.govuk-warning-text')).toHaveLength(0)
    })

    test('Should have no problems axe can find', async () => {
      stubDataAsset(deprecatedDocument('PUBLISHED'))

      const { response } = await load()

      await expectNoAccessibilityViolations(response.payload)
    })
  })

  describe('Manage this data asset', () => {
    test('Should link to the manage page only when the user can manage the data asset', async () => {
      stubDataAsset(dataAssetDocument({ canManage: true }))

      const { $ } = await load()
      const link = $('main a').filter(
        (_index, anchor) =>
          normalise($(anchor).text()) === 'Manage this data asset'
      )

      expect(link).toHaveLength(1)
      expect(link.attr('href')).toBe('/manage/data-assets/DA11111')
      expect(link.hasClass('govuk-link')).toBe(true)
      expect(link.closest('p.govuk-body')).toHaveLength(1)
      expect($('h1').nextAll().first().find('a').attr('href')).toBe(
        '/manage/data-assets/DA11111'
      )
    })

    test('Should not link to it when the API says canManage is false, or says nothing', async () => {
      const without = dataAssetDocument({ canManage: true })
      delete without.data.meta.permissions
      stubDataAsset(without)

      const { $ } = await load()

      expect($('main a[href^="/manage/"]')).toHaveLength(0)
    })

    test('Should have no problems axe can find for a manager', async () => {
      stubDataAsset(dataAssetDocument({ canManage: true }))

      const { response } = await load()

      await expectNoAccessibilityViolations(response.payload)
    })
  })

  describe('Text from the API is text (journey 1 criteria 10 and 13)', () => {
    test('Should show markup in the title, description, names and addresses as text', async () => {
      const document = dataAssetDocument()
      const markup = '<img src=x onerror=alert(1)>'
      document.data.attributes.titleName = `<script>alert(1)</script> Title`
      document.data.attributes.description = markup
      document.data.attributes.provenanceDescription = '<b>bold</b>'
      includedRecord(document, 'people', ids.owner).attributes.name = markup
      includedRecord(document, 'keywords', ids.keyword).attributes.name =
        '<i>k</i>'
      includedRecord(
        document,
        'distributions',
        ids.apiDistribution
      ).attributes.name = '<u>card</u>'
      includedRecord(document, 'dataAssets', 'DA11112').attributes.titleName =
        '<s>related</s>'
      includedRecord(
        document,
        'informationAssets',
        ids.informationAsset
      ).attributes.name = '<em>info</em>'
      stubDataAsset(document)

      const { response, $ } = await load()

      expect(response.payload).not.toContain('<script>alert(1)')
      expect(response.payload).not.toContain(markup)
      for (const tag of [
        '<b>bold',
        '<i>k',
        '<u>card',
        '<s>related',
        '<em>info'
      ]) {
        expect(response.payload).not.toContain(tag)
      }
      expect($('h1').text()).toContain('<script>alert(1)</script> Title')
      expect($('title').text()).toContain('<script>alert(1)</script> Title')
      expect($('main p.govuk-body-l').text()).toBe(markup)
    })
  })

  describe('Page not found', () => {
    test.each([
      ['a draft', 'DRAFT', false],
      ['a retired data asset', 'RETIRED', false],
      ['a draft, even for its manager', 'DRAFT', true],
      ['a retired data asset, even for its manager', 'RETIRED', true]
    ])(
      'Should show Page not found for %s (journey 1 criterion 16)',
      async (_scenario, state, canManage) => {
        stubDataAsset(dataAssetDocument({ state, canManage }))

        const { response, $ } = await load()

        expect(response.statusCode).toBe(statusCodes.notFound)
        expect($('title').text()).toBe(notFoundTitle)
        expect(normalise($('h1').text())).toBe('Page not found')
        expect(response.payload).not.toContain('Example Animal Movements')
        expect($('main').html()).not.toContain('manage')
        await expectNoAccessibilityViolations(response.payload)
      }
    )

    test('Should show Page not found for a data asset with no publication state, because the page fails closed', async () => {
      const document = dataAssetDocument()
      delete document.data.relationships.publicationState

      stubDataAsset(document)

      const { response } = await load()

      expect(response.statusCode).toBe(statusCodes.notFound)
    })

    test.each([
      [
        'NOT_FOUND',
        () => errorAnswer('/v1/data-assets/{dataAssetIdentifier}', 404)
      ],
      ['FORBIDDEN', () => apiError(403, 'FORBIDDEN')]
    ])(
      'Should show Page not found when the API says %s, and say nothing more',
      async (_code, answer) => {
        stubDataAsset(dataAssetDocument(), { [handlerKey]: answer })

        const { response, $ } = await load()

        expect(response.statusCode).toBe(statusCodes.notFound)
        expect($('title').text()).toBe(notFoundTitle)
        expect(response.payload).not.toContain('FORBIDDEN')
      }
    )

    test.each([
      ['in lower case', '/data-assets/da11111'],
      ['too short', '/data-assets/DA1111'],
      ['too long', '/data-assets/DA111111'],
      ['with a letter an identifier never has', '/data-assets/DA1111I'],
      ['with a zero', '/data-assets/DA11110'],
      ['that tries to climb out of the path', '/data-assets/DA11111%2F..%2Fme'],
      [
        'that tries to reach another part of the API',
        '/data-assets/DA11111%2Fdistributions'
      ],
      ['that is markup', '/data-assets/%3Cscript%3E']
    ])(
      'Should show Page not found for an identifier %s, without calling the API',
      async (_scenario, url) => {
        const { response, $ } = await load(url)

        expect(response.statusCode).toBe(statusCodes.notFound)
        expect($('title').text()).toBe(notFoundTitle)
        expect(backendRequests().filter(isDataAssetCall)).toHaveLength(0)
      }
    )
  })

  describe('What the page asks the API for (UD5, UD24)', () => {
    test('Should ask for the data asset with everything it shows, in one call, with the user’s own token', async () => {
      await load()
      const [call, ...others] = backendRequests().filter(isDataAssetCall)

      expect(others).toHaveLength(0)
      expect(new URL(call.url).pathname).toBe('/v1/data-assets/DA11111')
      expect(call.method).toBe('GET')
      expect(queryOf(call).get('include')).toBe(
        'organisation,deliveryGroup,informationAsset,creator,lastReviewedBy,keywords,distributions,distributions.dataService,governanceAssignments,governanceAssignments.person,custodians,custodians.organisation,dataAssetRelationships,dataAssetRelationships.target'
      )
      expect([...queryOf(call).keys()]).toEqual(['include'])
      expect(call.headers.get('authorization')).toBe('Bearer fake-access-token')
    })

    test('Should read the names it shows from the 13 reference lists and the organisations', async () => {
      await load()
      const paths = backendRequests().map(({ url }) => new URL(url).pathname)

      for (const list of [
        'data-asset-types',
        'domains',
        'categories',
        'jurisdictions',
        'data-asset-lifecycle-states',
        'update-frequencies',
        'security-classifications',
        'relationship-types',
        'distribution-types',
        'access-methods',
        'distribution-formats',
        'authentication-methods',
        'licences',
        'organisations'
      ]) {
        expect(paths).toContain(`/v1/${list}`)
      }
    })

    test('Should never put the token on the page', async () => {
      const { response } = await load()

      expect(response.payload).not.toContain('fake-access-token')
    })
  })

  describe('Reading the lists of names (UD11)', () => {
    function listCalls() {
      return backendRequests()
        .map(({ url }) => new URL(url).pathname)
        .filter(
          (path) => path !== '/v1/me' && !path.startsWith('/v1/data-assets')
        )
    }

    test('Should start reading the lists only after the data asset call has succeeded', async () => {
      const order = []
      stubBackend(
        catalogueHandlers({
          [handlerKey]: () => {
            order.push('data asset')
            return answerWith(dataAssetDocument())
          },
          'GET /v1/domains': () => {
            order.push('lists')
            return catalogueHandlers()['GET /v1/domains']()
          }
        })
      )

      await load()

      expect(order).toEqual(['data asset', 'lists'])
    })

    test.each([
      ['a draft', () => answerWith(dataAssetDocument({ state: 'DRAFT' }))],
      [
        'a retired data asset',
        () => answerWith(dataAssetDocument({ state: 'RETIRED' }))
      ],
      [
        'an unknown data asset',
        () => errorAnswer('/v1/data-assets/{dataAssetIdentifier}', 404)
      ],
      ['a failure', () => apiError(500, 'UNEXPECTED')]
    ])('Should read no list for %s', async (_scenario, answer) => {
      stubDataAsset(dataAssetDocument(), { [handlerKey]: answer })

      await load()

      expect(listCalls()).toEqual([])
    })

    test('Should read the organisations once for several visits, because their names are kept for everyone', async () => {
      await load()
      await load()

      expect(
        listCalls().filter((path) => path === '/v1/organisations')
      ).toHaveLength(1)
    })
  })

  describe('When something goes wrong', () => {
    test.each([
      [
        'the API fails',
        () => apiError(500, 'UNEXPECTED'),
        statusCodes.serviceUnavailable
      ],
      [
        'the API is asked too often',
        () => apiError(429, 'TOO_MANY_REQUESTS'),
        statusCodes.tooManyRequests
      ],
      [
        'the API answers with something the UI cannot read',
        () => answerWith({ data: { type: 'dataAssets', id: 'DA11111' } }),
        statusCodes.badGateway
      ],
      [
        'the API says a query parameter is not allowed, which is a defect in the UI',
        () => apiError(400, 'INVALID_QUERY_PARAMETER'),
        statusCodes.internalServerError
      ]
    ])(
      'Should show the problem page, with no details, when %s',
      async (_scenario, answer, expectedStatus) => {
        stubDataAsset(dataAssetDocument(), { [handlerKey]: answer })

        const { response, $ } = await load()

        expect(response.statusCode).toBe(expectedStatus)
        expect($('title').text()).toBe(problemTitle)
        expect($('main').text()).not.toMatch(/UNEXPECTED|INVALID_QUERY/)
        await expectNoAccessibilityViolations(response.payload)
      }
    )

    test.each(['/v1/domains', '/v1/licences', '/v1/organisations'])(
      'Should show the problem page when %s cannot be read, rather than a page with names missing',
      async (path) => {
        stubDataAsset(dataAssetDocument(), {
          [`GET ${path}`]: () => apiError(500, 'UNEXPECTED')
        })

        const { response } = await load()

        expect(response.statusCode).toBe(statusCodes.serviceUnavailable)
      }
    )

    test('Should not put what the user typed in the address in the log', async () => {
      stubDataAsset(dataAssetDocument(), {
        [handlerKey]: () => apiError(500, 'UNEXPECTED')
      })

      await load(`${pageUrl}?q=fake-secret-search-words`)

      expect(JSON.stringify(logged)).not.toContain('fake-secret-search-words')
    })

    test('Should send someone who is not signed in to sign in, without calling the API', async () => {
      const response = await server.inject({ method: 'GET', url: pageUrl })

      expect(response.statusCode).toBe(statusCodes.found)
      expect(response.headers.location).toBe(
        `/auth/sign-in?next=${encodeURIComponent(pageUrl)}`
      )
      expect(backendRequests()).toHaveLength(0)
    })
  })
})
