import { statusCodes } from '#/server/common/constants/status-codes.js'
import { clearReferenceDataCache } from '#/server/common/helpers/catalogue-api/reference-data.js'
import { createServer } from '#/server/server.js'
import { captureLogs, normalise } from '#/test-helpers/admin.js'
import { expectNoAccessibilityViolations } from '#/test-helpers/axe.js'
import { createBrowser } from '#/test-helpers/browser.js'
import { backendRequests, stubBackend } from '#/test-helpers/catalogue-api.js'
import { apiError, queryOf } from '#/test-helpers/catalogue-stubs.js'
import { includedRecord } from '#/test-helpers/data-asset-fixtures.js'
import {
  completeDocument,
  dataAssetAnswer,
  dataAssetPath,
  draftDocument,
  identifier,
  markBuilt,
  markEveryPageBuilt,
  markNoQuestionPageBuilt
} from '#/test-helpers/manage-data-asset.js'
import { manageHandlers } from '#/test-helpers/manage.js'
import { sections } from '../manage-sections.js'

const base = `/manage/data-assets/${identifier}`
const serviceName = 'Livestock Data Catalogue'
const notFoundTitle = 'Page not found'
const problemTitle = 'Sorry, there is a problem with the service'
const allWarning =
  'Saving a change will take this data asset out of the catalogue until you publish it again.'
const someWarning =
  'Changing some of these answers will take this data asset out of the catalogue until you publish it again. Each question tells you if it will.'

const sectionPaths = [
  'about',
  'classification',
  'status',
  'access-and-provenance',
  'dates',
  'review'
]

describe('The section summaries (UI-PAGES.md section 5.4, journeys 2 and 3 criteria 6, 16 and 24)', () => {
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
    restore = () => {}
  })

  afterEach(() => {
    restore()
  })

  function stubApi({
    document = completeDocument(),
    overrides = {},
    ...user
  } = {}) {
    stubBackend(
      manageHandlers(
        {
          [`GET ${dataAssetPath}`]: () => dataAssetAnswer(document),
          ...overrides
        },
        user
      )
    )
  }

  function load(path, auth) {
    const url = `${base}/${path}`
    return auth === undefined
      ? createBrowser(server).get(url)
      : createBrowser(server, auth).get(url)
  }

  function callsExceptMe() {
    return backendRequests().filter(
      (request) => new URL(request.url).pathname !== '/v1/me'
    )
  }

  /** The rows as [key, value, link of its Change action, its hidden text]. */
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

  function valuesOf($) {
    return Object.fromEntries(rowsOf($).map(([key, value]) => [key, value]))
  }

  describe('Every section', () => {
    test.each([
      ['about', 'About the data asset'],
      ['classification', 'Categories, keywords and jurisdictions'],
      ['status', 'Status and updates'],
      ['access-and-provenance', 'Access rights and provenance'],
      ['dates', 'Dates and coverage'],
      ['review', 'Review']
    ])(
      'Should show %s with the title "[section name]: [title]", a caption, a back link and a way back',
      async (path, name) => {
        stubApi()

        const { response, $ } = await load(path)

        expect(response.statusCode).toBe(statusCodes.ok)
        expect($('title').text()).toContain(
          `${name}: Example Animal Movements – ${serviceName}`
        )
        expect(normalise($('.govuk-caption-l').text())).toBe(
          'Example Animal Movements'
        )
        expect(normalise($('h1').text())).toBe(name)
        expect($('.govuk-back-link').attr('href')).toBe(base)
        const back = $('main p.govuk-body a')
        expect(normalise(back.text())).toBe(
          'Return to Example Animal Movements'
        )
        expect(back.attr('href')).toBe(base)
        expect($('.govuk-summary-list')).toHaveLength(1)
      }
    )

    test('Should not exist for a section whose page is a later pull request', async () => {
      stubApi()

      for (const path of [
        'distributions',
        'information-asset',
        'related-resources',
        'no-such-section'
      ]) {
        const { response } = await load(path)

        expect(response.statusCode, path).toBe(statusCodes.notFound)
      }
    })

    test('Should show text from the API as text, never as markup', async () => {
      const document = completeDocument()
      document.data.attributes.titleName = '<script>alert(1)</script>'
      stubApi({ document })

      const { $ } = await load('about')

      expect($('main script')).toHaveLength(0)
      expect(valuesOf($).Title).toBe('<script>alert(1)</script>')
    })
  })

  describe('About the data asset', () => {
    test('Should show every answer as a name, with the owning organisation and the identifier having no Change link (Q37, criterion 24)', async () => {
      restore = markEveryPageBuilt()
      stubApi()

      const { $ } = await load('about')

      expect(rowsOf($)).toEqual([
        ['Title', 'Example Animal Movements', `${base}/about/title`, 'title'],
        [
          'Description',
          'Example movements of cattle, sheep, goats and pigs between holdings',
          `${base}/about/description`,
          'description'
        ],
        ['Owning organisation', 'Example Agency', null, null],
        [
          'Data asset type',
          'Master Data',
          `${base}/about/type`,
          'data asset type'
        ],
        ['Domain', 'Animal', `${base}/about/domain`, 'domain'],
        ['Version', '2.1', `${base}/about/version`, 'version'],
        ['Identifier', identifier, null, null]
      ])
    })

    test('Should ask the API to include the owning organisation', async () => {
      stubApi()

      await load('about')

      const read = backendRequests().find(
        (request) => new URL(request.url).pathname === dataAssetPath
      )
      expect(queryOf(read).get('include')).toBe('organisation')
    })

    test('Should say "Not provided" for an optional answer left out, and keep its Change link', async () => {
      restore = markBuilt('about/version')
      const document = completeDocument()
      delete document.data.attributes.versionNumber
      stubApi({ document })

      const { $ } = await load('about')

      expect(rowsOf($).find(([key]) => key === 'Version')).toEqual([
        'Version',
        'Not provided',
        `${base}/about/version`,
        'version'
      ])
    })

    test('Should show a required answer not given yet as a link to its question, with no Change link', async () => {
      restore = markBuilt('about/type', 'about/domain', 'about/title')
      stubApi({ document: draftDocument() })

      const { $ } = await load('about')

      const type = $('main .govuk-summary-list__row')
        .filter(
          (_index, row) =>
            normalise($(row).find('dt').text()) === 'Data asset type'
        )
        .first()
      expect(normalise(type.find('dd a').text())).toBe(
        'Select the type of data'
      )
      expect(type.find('dd a').attr('href')).toBe(`${base}/about/type`)
      expect(type.find('.govuk-summary-list__actions a')).toHaveLength(0)
      const domain = rowsOf($).find(([key]) => key === 'Domain')
      expect(domain[1]).toBe('Select the domain')
      expect(domain[2]).toBeNull()
      // Its title is answered, so it has a Change link, and no link in its value
      const title = rowsOf($).find(([key]) => key === 'Title')
      expect(title[2]).toBe(`${base}/about/title`)
    })

    test('Should say "Not provided", with no link, for a required answer whose question page is not built yet', async () => {
      restore = markNoQuestionPageBuilt()
      stubApi({ document: draftDocument() })

      const { $ } = await load('about')

      expect(valuesOf($)['Data asset type']).toBe('Not provided')
      expect($('main .govuk-summary-list a')).toHaveLength(0)
    })

    test('Should say "Name not available" for a code the list cannot name, never the code', async () => {
      const document = completeDocument()
      document.data.relationships.domain.data.id = 'NEW_DOMAIN'
      stubApi({ document })

      const { $ } = await load('about')

      expect(valuesOf($).Domain).toBe('Name not available')
      expect($('main').text()).not.toContain('NEW_DOMAIN')
    })
  })

  describe('Categories, keywords and jurisdictions', () => {
    test('Should list each answer, with Welsh keywords marked', async () => {
      restore = markEveryPageBuilt()
      stubApi()

      const { $ } = await load('classification')

      expect(rowsOf($)).toEqual([
        [
          'Categories',
          'Animal Movement Animal Health',
          `${base}/classification/categories`,
          'categories'
        ],
        [
          'Keywords',
          'Movement Symudiad',
          `${base}/classification/keywords`,
          'keywords'
        ],
        [
          'Jurisdictions',
          'England Wales',
          `${base}/classification/jurisdictions`,
          'jurisdictions'
        ]
      ])
      expect($('li[lang="cy"]').text()).toBe('Symudiad')
    })

    test('Should ask for the keywords with the data asset', async () => {
      stubApi()

      await load('classification')

      const read = backendRequests().find(
        (request) => new URL(request.url).pathname === dataAssetPath
      )
      expect(queryOf(read).get('include')).toBe('keywords')
    })

    test('Should show each missing answer as a link to its question once those pages are built', async () => {
      restore = markEveryPageBuilt()
      stubApi({ document: draftDocument() })

      const { $ } = await load('classification')

      expect(
        rowsOf($).map(([key, value, change]) => [key, value, change])
      ).toEqual([
        ['Categories', 'Select at least one category', null],
        ['Keywords', 'Enter at least one keyword', null],
        ['Jurisdictions', 'Select at least one jurisdiction', null]
      ])
    })
  })

  describe('Status and updates', () => {
    test('Should show the lifecycle state and the update frequency', async () => {
      restore = markEveryPageBuilt()
      stubApi()

      const { $ } = await load('status')

      expect(rowsOf($)).toEqual([
        [
          'Lifecycle state',
          'Active',
          `${base}/status/lifecycle`,
          'lifecycle state'
        ],
        [
          'Update frequency',
          'Daily',
          `${base}/status/update-frequency`,
          'update frequency'
        ]
      ])
    })

    test('Should show the missing answers as links to their questions', async () => {
      restore = markEveryPageBuilt()
      stubApi({ document: draftDocument() })

      const { $ } = await load('status')

      expect(valuesOf($)).toEqual({
        'Lifecycle state': 'Select the stage the data asset is at',
        'Update frequency': 'Select how often the data is updated'
      })
    })
  })

  describe('Access rights and provenance', () => {
    test('Should show the creator by name', async () => {
      restore = markEveryPageBuilt()
      stubApi()

      const { $ } = await load('access-and-provenance')

      expect(rowsOf($)).toEqual([
        [
          'Access rights',
          'Available to Defra group staff who need it for their work',
          `${base}/access-and-provenance/access-rights`,
          'access rights'
        ],
        [
          'Provenance',
          'Collected from example movement reports made by keepers',
          `${base}/access-and-provenance/provenance`,
          'provenance'
        ],
        [
          'Creator',
          'Example Creator',
          `${base}/access-and-provenance/creator`,
          'creator'
        ]
      ])
    })

    test('Should say why there is no name when the directory could not give one, and ask for the creator with the data asset', async () => {
      const document = completeDocument()
      includedRecord(
        document,
        'people',
        '00000000-0000-4000-8000-000000000205'
      ).meta.directoryStatus = 'notFound'
      stubApi({ document })

      const { $ } = await load('access-and-provenance')

      expect(valuesOf($).Creator).toBe('No longer in Microsoft Entra ID')
      const read = backendRequests().find(
        (request) => new URL(request.url).pathname === dataAssetPath
      )
      expect(queryOf(read).get('include')).toBe('creator')
    })

    test('Should show the missing answers as links to their questions', async () => {
      restore = markEveryPageBuilt()
      stubApi({ document: draftDocument() })

      const { $ } = await load('access-and-provenance')

      expect(valuesOf($)).toEqual({
        'Access rights': 'Enter who can access and use the data',
        Provenance: 'Enter where the data comes from',
        Creator: 'Select who created the data'
      })
    })

    test('Should say "Name not available" for a creator the answer did not include', async () => {
      const document = completeDocument()
      document.included = document.included.filter(
        (record) => record.id !== '00000000-0000-4000-8000-000000000205'
      )
      stubApi({ document })

      const { $ } = await load('access-and-provenance')

      expect(valuesOf($).Creator).toBe('Name not available')
    })
  })

  describe('Dates and coverage', () => {
    test('Should show each date as the plan words it, with the Acceptance and Metadata Dates having no Change link', async () => {
      restore = markEveryPageBuilt()
      stubApi()

      const { $ } = await load('dates')

      expect(rowsOf($)).toEqual([
        [
          'Created',
          '15 January 2026',
          `${base}/dates/created`,
          'date the data asset was created'
        ],
        ['Accepted', '1 September 2026', null, null],
        [
          'Data last changed',
          '1 October 2026',
          `${base}/dates/last-changed`,
          'date the data was last changed'
        ],
        [
          'Valid',
          '1 February 2026 to 31 December 2030',
          `${base}/dates/valid`,
          'dates it is valid'
        ],
        [
          'Period covered',
          '1 January 2020 to 30 June 2026',
          `${base}/dates/coverage`,
          'period the data covers'
        ],
        [
          'Area covered',
          'England and Wales',
          `${base}/dates/area`,
          'area the data covers'
        ],
        ['Catalogue entry last changed', '20 November 2026', null, null]
      ])
    })

    test('Should say a data asset with no end date has none, and that it is accepted when first published', async () => {
      const document = completeDocument({ state: 'DRAFT' })
      delete document.data.attributes.validToDate
      delete document.data.attributes.acceptanceDate
      stubApi({ document })

      const { $ } = await load('dates')

      expect(valuesOf($).Valid).toBe('From 1 February 2026, with no end date')
      expect(valuesOf($).Accepted).toBe('Set when it is first published')
    })

    test('Should show the date the data was deleted when there is one, and the period when only one end is known', async () => {
      const document = completeDocument({ state: 'RETIRED' })
      document.data.attributes.deletionDate = '2027-03-31'
      delete document.data.attributes.coverageStartDate
      stubApi({ document })

      const { $ } = await load('dates')

      expect(valuesOf($)['Data deleted']).toBe('31 March 2027')
      expect(valuesOf($)['Period covered']).toBe('Until 30 June 2026')
    })

    test('Should show the missing answers as links to their questions, and the optional ones as not provided', async () => {
      restore = markEveryPageBuilt()
      stubApi({ document: draftDocument() })

      const { $ } = await load('dates')

      expect(
        rowsOf($).map(([key, value, change]) => [key, value, change])
      ).toEqual([
        ['Created', 'Enter the date the data asset was created', null],
        ['Accepted', 'Set when it is first published', null],
        ['Data last changed', 'Enter the date the data was last changed', null],
        ['Valid', 'Enter the date the data asset is valid from', null],
        ['Period covered', 'Not provided', `${base}/dates/coverage`],
        ['Area covered', 'Not provided', `${base}/dates/area`],
        ['Catalogue entry last changed', '25 November 2026', null]
      ])
    })
  })

  describe('Review', () => {
    test('Should show the review frequency, the last review, who reviewed it, when the next is due and who approved it', async () => {
      restore = markEveryPageBuilt()
      const document = completeDocument()
      document.data.relationships.approvedBy = {
        data: { type: 'people', id: '00000000-0000-4000-8000-000000000207' }
      }
      document.included.push({
        type: 'people',
        id: '00000000-0000-4000-8000-000000000207',
        attributes: { name: 'Example Approver' },
        meta: { directoryStatus: 'found' }
      })
      stubApi({ document })

      const { $ } = await load('review')

      expect(rowsOf($)).toEqual([
        [
          'Review frequency',
          'Every 12 months',
          `${base}/review/frequency`,
          'review frequency'
        ],
        ['Last reviewed', '20 November 2026', null, null],
        ['Reviewed by', 'Example Reviewer', null, null],
        ['Next review due', '20 November 2027', null, null],
        ['Approved by', 'Example Approver', null, null]
      ])
    })

    test('Should ask the API for the last reviewer and the approver, which managers may ask for', async () => {
      stubApi()

      await load('review')

      const read = backendRequests().find(
        (request) => new URL(request.url).pathname === dataAssetPath
      )
      expect(queryOf(read).get('include')).toBe('lastReviewedBy,approvedBy')
    })

    test('Should say "Every 1 month" for a single month, and "Not provided" for what is not there', async () => {
      const document = draftDocument({
        attributes: { reviewFrequencyMonthQuantity: 1 }
      })
      stubApi({ document })

      const { $ } = await load('review')

      expect(valuesOf($)).toEqual({
        'Review frequency': 'Every 1 month',
        'Last reviewed': 'Not provided',
        'Reviewed by': 'Not provided',
        'Next review due': 'Not provided',
        'Approved by': 'Not provided'
      })
    })

    test('Should say "Not provided" for a review frequency that is not a whole number', async () => {
      const document = draftDocument({
        attributes: { reviewFrequencyMonthQuantity: 1.5 }
      })
      stubApi({ document })

      const { $ } = await load('review')

      expect(valuesOf($)['Review frequency']).toBe('Not provided')
    })

    test('Should show "Page not found" to a user who does not manage the data asset, whom the API refuses the approver (INVALID_QUERY_PARAMETER)', async () => {
      stubApi({
        overrides: {
          [`GET ${dataAssetPath}`]: () =>
            apiError(statusCodes.badRequest, 'INVALID_QUERY_PARAMETER')
        }
      })

      const { response, $ } = await load('review')

      expect(response.statusCode).toBe(statusCodes.notFound)
      expect(normalise($('h1').text())).toBe(notFoundTitle)
      expect(logs.text()).toContain('manage-page-refused')
    })

    test('Should show the problem page when another section is refused the same way, which only a defect in the UI causes', async () => {
      stubApi({
        overrides: {
          [`GET ${dataAssetPath}`]: () =>
            apiError(statusCodes.badRequest, 'INVALID_QUERY_PARAMETER')
        }
      })

      const { response, $ } = await load('about')

      expect(response.statusCode).toBe(statusCodes.internalServerError)
      expect(normalise($('h1').text())).toBe(problemTitle)
    })
  })

  describe('The Record a review button (criterion 19)', () => {
    test('Should be a secondary button on the Review summary once its page is built', async () => {
      restore = markBuilt('review/record')
      stubApi()

      const { $ } = await load('review')

      const button = $('main a.govuk-button')
      expect(normalise(button.text())).toBe('Record a review')
      expect(button.attr('href')).toBe(`${base}/review/record`)
      expect(button.hasClass('govuk-button--secondary')).toBe(true)
    })

    test('Should not be shown while its page is not built, so nothing leads to Page not found', async () => {
      stubApi()

      const { $ } = await load('review')

      expect($('main a.govuk-button')).toHaveLength(0)
    })

    test('Should not be shown for a retired data asset', async () => {
      restore = markBuilt('review/record')
      stubApi({ document: completeDocument({ state: 'RETIRED' }) })

      const { $ } = await load('review')

      expect($('main a.govuk-button')).toHaveLength(0)
    })

    test('Should be shown for a deprecated data asset, which can still be changed (MNT-AC-009)', async () => {
      restore = markBuilt('review/record')
      stubApi({ document: completeDocument({ state: 'DEPRECATED' }) })

      const { $ } = await load('review')

      expect($('main a.govuk-button')).toHaveLength(1)
    })

    test.each(['about', 'dates', 'status'])(
      'Should not be on the %s summary',
      async (path) => {
        restore = markBuilt('review/record')
        stubApi()

        const { $ } = await load(path)

        expect($('main a.govuk-button')).toHaveLength(0)
      }
    )
  })

  describe('The Change links follow what the user may change (criteria 16 and 24, MNT-AC-055)', () => {
    test('Should have none for a retired data asset, and say "Not provided" instead of a link to a missing answer', async () => {
      restore = markEveryPageBuilt()
      const document = draftDocument()
      document.data.relationships.publicationState.data.id = 'RETIRED'
      stubApi({ document })

      for (const path of sectionPaths) {
        const { response, $ } = await load(path)

        expect(response.statusCode, path).toBe(statusCodes.ok)
        expect($('main .govuk-summary-list__actions'), path).toHaveLength(0)
        expect($('main .govuk-summary-list a'), path).toHaveLength(0)
      }
    })

    test.each(['PUBLISHED', 'DEPRECATED', 'DRAFT'])(
      'Should have them for a %s data asset the user manages',
      async (state) => {
        restore = markEveryPageBuilt()
        stubApi({ document: completeDocument({ state }) })

        const { $ } = await load('about')

        expect($('main .govuk-summary-list__actions a')).toHaveLength(5)
      }
    )

    test('Should have none until the question pages are built, so nothing leads to Page not found', async () => {
      restore = markNoQuestionPageBuilt()
      stubApi()

      for (const path of sectionPaths) {
        const { $ } = await load(path)

        expect($('main .govuk-summary-list a'), path).toHaveLength(0)
      }
    })

    test('Should give each Change link hidden text that names the answer, so it is not just "Change"', async () => {
      restore = markEveryPageBuilt()
      stubApi()

      const { $ } = await load('about')

      const links = $('.govuk-summary-list__actions a')
        .toArray()
        .map((link) => normalise($(link).text()))
      expect(links[0]).toBe('Change title')
      expect(links).toContain('Change data asset type')
      expect(
        $('.govuk-summary-list__actions .govuk-visually-hidden')
      ).toHaveLength(5)
    })

    test('Should write out the Change link of every answer in every section, none made from the row name', async () => {
      restore = markEveryPageBuilt()
      stubApi()
      const changeLinks = {}

      for (const path of sectionPaths) {
        const { $ } = await load(path)
        changeLinks[path] = $('.govuk-summary-list__actions a')
          .toArray()
          .map((link) => normalise($(link).text()))
      }

      expect(changeLinks).toEqual({
        about: [
          'Change title',
          'Change description',
          'Change data asset type',
          'Change domain',
          'Change version'
        ],
        classification: [
          'Change categories',
          'Change keywords',
          'Change jurisdictions'
        ],
        status: ['Change lifecycle state', 'Change update frequency'],
        'access-and-provenance': [
          'Change access rights',
          'Change provenance',
          'Change creator'
        ],
        dates: [
          'Change date the data asset was created',
          'Change date the data was last changed',
          'Change dates it is valid',
          'Change period the data covers',
          'Change area the data covers'
        ],
        review: ['Change review frequency']
      })
    })
  })

  describe('The warning on a published data asset (UD15, MNT-AC-013)', () => {
    test.each(['classification', 'status', 'access-and-provenance'])(
      'Should say that saving any change will take it out of the catalogue on %s, where every answer is material',
      async (path) => {
        restore = markEveryPageBuilt()
        stubApi({ document: completeDocument({ state: 'PUBLISHED' }) })

        const { $ } = await load(path)

        expect(normalise($('.govuk-warning-text__text').text())).toBe(
          `Warning ${allWarning}`
        )
      }
    )

    test.each(['about', 'dates'])(
      'Should say that changing some of the answers will, and that each question says so, on %s, where only some are material',
      async (path) => {
        restore = markEveryPageBuilt()
        stubApi({ document: completeDocument({ state: 'PUBLISHED' }) })

        const { $ } = await load(path)

        expect(normalise($('.govuk-warning-text__text').text())).toBe(
          `Warning ${someWarning}`
        )
      }
    )

    test('Should have no warning on the Review summary, where no answer is material', async () => {
      restore = markEveryPageBuilt()
      stubApi({ document: completeDocument({ state: 'PUBLISHED' }) })

      const { $ } = await load('review')

      expect($('.govuk-warning-text')).toHaveLength(0)
    })

    test.each(['DRAFT', 'DEPRECATED', 'RETIRED'])(
      'Should have no warning for a %s data asset',
      async (state) => {
        restore = markEveryPageBuilt()
        stubApi({ document: completeDocument({ state }) })

        const { $ } = await load('classification')

        expect($('.govuk-warning-text')).toHaveLength(0)
      }
    )

    test('Should have no warning while there is no way to change an answer, because saving is not possible yet', async () => {
      restore = markNoQuestionPageBuilt()
      stubApi({ document: completeDocument({ state: 'PUBLISHED' }) })

      const { $ } = await load('classification')

      expect($('.govuk-warning-text')).toHaveLength(0)
    })
  })

  describe('Who can see them (criteria 2 and 24, REG-AC-012, MNT-AC-004)', () => {
    test('Should show a catalogue user "Page not found" on every section, and read nothing', async () => {
      stubApi({ roles: ['CatalogueUser'] })
      const browser = createBrowser(server)

      for (const path of sectionPaths) {
        const { response } = await browser.get(`${base}/${path}`)

        expect(response.statusCode, path).toBe(statusCodes.notFound)
      }
      expect(callsExceptMe()).toHaveLength(0)
    })

    test('Should show "Page not found" for a data asset the user does not manage, though the API gives it to them', async () => {
      stubApi({
        document: completeDocument({ permissions: { canManage: false } })
      })

      for (const path of sectionPaths) {
        const { response, $ } = await load(path)

        expect(response.statusCode, path).toBe(statusCodes.notFound)
        expect($('main').text()).not.toContain('Example Animal Movements')
      }
    })

    test('Should read only the data asset for a user who does not manage it, on every section that is built, so the lists, the organisations and the publication checks are never read for them', async () => {
      stubApi({
        document: completeDocument({ permissions: { canManage: false } })
      })
      const browser = createBrowser(server)
      const builtPaths = sections
        .filter(({ isBuilt }) => isBuilt)
        .map(({ path }) => path)

      for (const path of builtPaths) {
        const { response } = await browser.get(`${base}/${path}`)

        expect(response.statusCode, path).toBe(statusCodes.notFound)
      }

      expect(builtPaths).toContain('distributions')
      expect(builtPaths).toContain('responsibility')
      expect(
        callsExceptMe().map(
          ({ method, url }) => `${method} ${new URL(url).pathname}`
        )
      ).toEqual(builtPaths.map(() => `GET ${dataAssetPath}`))
    })

    test.each([
      ['NOT_FOUND', statusCodes.notFound],
      ['FORBIDDEN', statusCodes.forbidden]
    ])(
      'Should show "Page not found" when the API says %s',
      async (code, status) => {
        stubApi({
          overrides: { [`GET ${dataAssetPath}`]: () => apiError(status, code) }
        })

        const { response } = await load('about')

        expect(response.statusCode).toBe(statusCodes.notFound)
      }
    )

    test.each(['da11111', 'DA1111', 'DA1111I'])(
      'Should show "Page not found" for the identifier %s with no call to the API',
      async (bad) => {
        stubApi()

        const { response } = await createBrowser(server).get(
          `/manage/data-assets/${bad}/about`
        )

        expect(response.statusCode).toBe(statusCodes.notFound)
        expect(callsExceptMe()).toHaveLength(0)
      }
    )

    test('Should send someone who is not signed in to sign in', async () => {
      stubApi()

      const { response } = await load('about', null)

      expect([statusCodes.found, statusCodes.seeOther]).toContain(
        response.statusCode
      )
      expect(response.headers.location).toContain('/auth/sign-in')
    })

    test.each([
      [
        statusCodes.internalServerError,
        'UNEXPECTED',
        statusCodes.serviceUnavailable
      ],
      [
        statusCodes.tooManyRequests,
        'TOO_MANY_REQUESTS',
        statusCodes.tooManyRequests
      ]
    ])(
      'Should show the problem page when the API says %s',
      async (status, code, shown) => {
        stubApi({
          overrides: { [`GET ${dataAssetPath}`]: () => apiError(status, code) }
        })

        const { response, $ } = await load('dates')

        expect(response.statusCode).toBe(shown)
        expect(normalise($('h1').text())).toBe(problemTitle)
      }
    )

    test('Should show the problem page when a reference list cannot be read', async () => {
      stubApi({
        overrides: {
          'GET /v1/domains': () =>
            apiError(statusCodes.internalServerError, 'UNEXPECTED')
        }
      })

      const { response } = await load('about')

      expect(response.statusCode).toBe(statusCodes.serviceUnavailable)
    })
  })

  describe('The success banner for the next page only', () => {
    test('Should show a message the session holds before the heading, once', async () => {
      stubApi()
      const probe = await createServer()
      probe.route({
        method: 'GET',
        path: '/test-remember-message',
        handler(request) {
          request.yar.set('manageMessage', 'A made-up message')
          return 'ok'
        }
      })
      await probe.initialize()

      try {
        const browser = createBrowser(probe)
        await browser.get('/test-remember-message')
        const first = await browser.get(`${base}/about`)
        const second = await browser.get(`${base}/about`)

        expect(
          normalise(first.$('.govuk-notification-banner--success').text())
        ).toContain('A made-up message')
        expect(second.$('.govuk-notification-banner')).toHaveLength(0)
      } finally {
        await probe.stop({ timeout: 0 })
      }
    })
  })

  describe('Accessibility (axe, every page state)', () => {
    test.each(sectionPaths)(
      'Should have no problems axe can find on %s for a published data asset with every link built',
      async (path) => {
        restore = markEveryPageBuilt()
        stubApi({ document: completeDocument({ state: 'PUBLISHED' }) })

        const { response } = await load(path)

        await expectNoAccessibilityViolations(response.payload)
      }
    )

    test.each(sectionPaths)(
      'Should have no problems axe can find on %s for a new draft with answers to give',
      async (path) => {
        restore = markEveryPageBuilt()
        stubApi({ document: draftDocument() })

        const { response } = await load(path)

        await expectNoAccessibilityViolations(response.payload)
      }
    )

    test.each(['DEPRECATED', 'RETIRED'])(
      'Should have no problems axe can find on the Review summary of a %s data asset',
      async (state) => {
        restore = markEveryPageBuilt()
        stubApi({ document: completeDocument({ state }) })

        const { response } = await load('review')

        await expectNoAccessibilityViolations(response.payload)
      }
    )
  })
})
