import { statusCodes } from '#/server/common/constants/status-codes.js'
import { clearReferenceDataCache } from '#/server/common/helpers/catalogue-api/reference-data.js'
import { createServer } from '#/server/server.js'
import { captureLogs, normalise } from '#/test-helpers/admin.js'
import { expectNoAccessibilityViolations } from '#/test-helpers/axe.js'
import { createBrowser } from '#/test-helpers/browser.js'
import { backendRequests, stubBackend } from '#/test-helpers/catalogue-api.js'
import { apiError } from '#/test-helpers/catalogue-stubs.js'
import { ids as fixtureIds } from '#/test-helpers/data-asset-fixtures.js'
import {
  checksAnswer,
  checksPath,
  completeDocument,
  dataAssetAnswer,
  dataAssetPath,
  draftDocument,
  identifier,
  markNotBuilt,
  newDraftChecks
} from '#/test-helpers/manage-data-asset.js'
import {
  manageHandlers,
  publicationStatesAnswer
} from '#/test-helpers/manage.js'
import { stubQuestionApi } from '#/test-helpers/questions.js'

const base = `/manage/data-assets/${identifier}`
const publishAddress = `${base}/publish`
const notFoundTitle = 'Page not found'
const problemTitle = 'Sorry, there is a problem with the service'
const draftTitle = 'Example Draft Movements'
const readyTitle = 'Example Animal Movements'
const apiDistribution = `distributions/${fixtureIds.apiDistribution}`
const publishableDraft = () =>
  draftDocument({ permissions: { canPublish: true } })
const readyDraft = (permissions = {}) =>
  completeDocument({
    state: 'DRAFT',
    permissions: { canPublish: true, ...permissions }
  })

describe('Check and publish (UI-PAGES.md sections 3.3 and 5.10, journeys 2 and 3 criteria 11 to 13, S11 and S26)', () => {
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

  function stubApi({
    document = publishableDraft(),
    checks = checksAnswer(newDraftChecks),
    overrides = {},
    ...user
  } = {}) {
    stubBackend(
      manageHandlers(
        {
          [`GET ${dataAssetPath}`]: () => dataAssetAnswer(document),
          [`GET ${checksPath}`]: () => checks,
          'GET /v1/publication-states': () => publicationStatesAnswer(),
          ...overrides
        },
        user
      )
    )
  }

  function load(url = publishAddress, auth) {
    return auth === undefined
      ? createBrowser(server).get(url)
      : createBrowser(server, auth).get(url)
  }

  function callsExceptMe() {
    return backendRequests().filter(
      (request) => new URL(request.url).pathname !== '/v1/me'
    )
  }

  /** The unrecognised checks that were logged, as structured fields */
  function loggedChecks() {
    return logs.entries
      .filter(({ args }) => args[0]?.publicationCheck)
      .map(({ args }) => args[0].publicationCheck)
  }

  /** What "You need to:" lists, as [text, link] */
  function actionsOf($) {
    return $('main ul.govuk-list--bullet li')
      .toArray()
      .map((item) => [
        normalise($(item).text()),
        $(item).find('a').attr('href') ?? null
      ])
  }

  /** The cards of "Check before you publish", by title, with their rows */
  function cardsOf($) {
    return Object.fromEntries(
      $('.govuk-summary-card')
        .toArray()
        .map((card) => [
          normalise($(card).find('.govuk-summary-card__title').first().text()),
          $(card)
            .find('.govuk-summary-list__row')
            .toArray()
            .map((row) => ({
              key: normalise($(row).find('.govuk-summary-list__key').text()),
              value: normalise(
                $(row).find('.govuk-summary-list__value').text()
              ),
              change: $(row)
                .find('.govuk-summary-list__actions a')
                .attr('href'),
              hidden: normalise(
                $(row)
                  .find('.govuk-summary-list__actions .govuk-visually-hidden')
                  .text()
              )
            }))
        ])
    )
  }

  describe('Something is outstanding (criterion 11)', () => {
    test('Should say you cannot publish yet, list every outstanding check as an action that links to the page that fixes it, and have no Publish button', async () => {
      stubApi()

      const { response, $ } = await load()

      expect(response.statusCode).toBe(statusCodes.ok)
      expect($('title').text()).toContain(
        `You cannot publish ${draftTitle} yet – Livestock Data Catalogue`
      )
      expect(normalise($('h1').text())).toBe(
        `You cannot publish ${draftTitle} yet`
      )
      expect(normalise($('main h1 + p').text())).toBe('You need to:')
      expect(actionsOf($)).toEqual([
        [
          'say who can access and use the data',
          `${base}/access-and-provenance/access-rights`
        ],
        [
          'say where the data comes from',
          `${base}/access-and-provenance/provenance`
        ],
        ['say who created the data', `${base}/access-and-provenance/creator`],
        ['give the date the data asset was created', `${base}/dates/created`],
        [
          'give the date the data was last changed',
          `${base}/dates/last-changed`
        ],
        ['give the date the data asset is valid from', `${base}/dates/valid`],
        ['say what type of data it is', `${base}/about/type`],
        ['choose its livestock domain', `${base}/about/domain`],
        ['say what stage the data asset is at', `${base}/status/lifecycle`],
        [
          'say how often the data is updated',
          `${base}/status/update-frequency`
        ],
        ['add at least one category', `${base}/classification/categories`],
        ['add at least one keyword', `${base}/classification/keywords`],
        [
          'say where the data asset applies',
          `${base}/classification/jurisdictions`
        ],
        [
          'ask a catalogue administrator to add a data owner',
          `${base}/responsibility`
        ],
        ['add at least one distribution', `${base}/distributions/add`],
        [
          'choose the information asset that governs this data asset',
          `${base}/information-asset/choose`
        ]
      ])
      expect($('main form')).toHaveLength(0)
      expect($('main button')).toHaveLength(0)
      expect(normalise($('main').text())).not.toContain('Publish data asset')
    })

    test('Should end with a link to return to the data asset, and a back link to its overview', async () => {
      stubApi()

      const { $ } = await load()

      const link = $('main p a').last()
      expect(normalise(link.text())).toBe(`Return to ${draftTitle}`)
      expect(link.attr('href')).toBe(base)
      expect($('.govuk-back-link').attr('href')).toBe(base)
    })

    test('Should tell an administrator to add a data owner and a data steward, and link to the pages that do', async () => {
      stubApi({
        roles: ['Administrator'],
        document: draftDocument({
          permissions: { canPublish: true, canAssignRoles: true }
        }),
        checks: checksAnswer([
          ['DATA_OWNER_REQUIRED', 'governanceAssignments'],
          ['DATA_STEWARD_REQUIRED', 'governanceAssignments']
        ])
      })

      const { $ } = await load()

      expect(actionsOf($)).toEqual([
        ['add a data owner', `${base}/responsibility/data-owner/add`],
        ['add a data steward', `${base}/responsibility/data-steward/add`]
      ])
    })

    test('Should tell a data steward to ask a catalogue administrator for a data owner or a data steward', async () => {
      stubApi({
        checks: checksAnswer([
          ['DATA_OWNER_REQUIRED', 'governanceAssignments'],
          ['DATA_STEWARD_REQUIRED', 'governanceAssignments']
        ])
      })

      const { $ } = await load()

      expect(actionsOf($)).toEqual([
        [
          'ask a catalogue administrator to add a data owner',
          `${base}/responsibility`
        ],
        [
          'ask a catalogue administrator to add a data steward',
          `${base}/responsibility`
        ]
      ])
    })

    test('Should name each distribution and link to its own page (criterion 14, S26)', async () => {
      stubApi({
        document: readyDraft(),
        checks: checksAnswer([
          [
            'DISTRIBUTION_ATTRIBUTE_OUTSTANDING',
            `${apiDistribution}/distributionType`
          ],
          [
            'DISTRIBUTION_ATTRIBUTE_OUTSTANDING',
            `${apiDistribution}/accessMethod`
          ],
          [
            'DISTRIBUTION_ATTRIBUTE_OUTSTANDING',
            `${apiDistribution}/authenticationMethod`
          ],
          [
            'DISTRIBUTION_FORMAT_REQUIRED',
            `${apiDistribution}/distributionFormat`
          ],
          ['DISTRIBUTION_LICENCE_REQUIRED', `${apiDistribution}/licence`],
          [
            'DISTRIBUTION_REFERENCE_INVALID',
            `${apiDistribution}/accessReference`
          ]
        ])
      })

      const { $ } = await load()

      const own = `${base}/${apiDistribution}`
      const name = 'Example Movements API'
      expect(actionsOf($)).toEqual([
        [`say what type of distribution ${name} is`, `${own}/type`],
        [`say how ${name} is accessed`, `${own}/access-method`],
        [`say what authentication ${name} needs`, `${own}/authentication`],
        [`give the distribution ${name} a format`, `${own}/format`],
        [`give the distribution ${name} a licence`, `${own}/licence`],
        [`correct the addresses of ${name}`, `${own}/addresses`]
      ])
    })

    test('Should link to the page that fixes each check, however many there are, using the member the API names', async () => {
      stubApi({
        checks: checksAnswer([
          ['ATTRIBUTE_OUTSTANDING', 'metadataDate'],
          ['DATES_CONFLICT', 'modificationDate'],
          ['DATES_CONFLICT', 'validToDate'],
          ['DATES_CONFLICT', 'coverageEndDate']
        ])
      })

      const { $ } = await load()

      expect(actionsOf($)).toEqual([
        ['save the title again to date this entry', `${base}/about/title`],
        [
          'correct the date the data was last changed, which is before the date it was created',
          `${base}/dates/last-changed`
        ],
        [
          'correct the date the data asset is valid to, which is before the date it is valid from',
          `${base}/dates/valid`
        ],
        [
          'correct the period the data covers, which ends before it starts',
          `${base}/dates/coverage`
        ]
      ])
    })

    describe('DATES_CONFLICT (criterion 12, A10)', () => {
      const conflict = checksAnswer([['DATES_CONFLICT', 'acceptanceDate']])

      test('Should say the Creation Date is after today when today is before it, on a first publication', async () => {
        const document = publishableDraft()
        delete document.data.attributes.acceptanceDate
        stubApi({ document, checks: conflict })

        const { $ } = await load()

        expect(actionsOf($)).toEqual([
          [
            'correct the date the data asset was created, which is after today',
            `${base}/dates/created`
          ]
        ])
      })

      test('Should say it is after the date the data asset was accepted when it has been published before', async () => {
        const document = publishableDraft()
        document.data.attributes.acceptanceDate = '2026-03-01'
        stubApi({ document, checks: conflict })

        const { $ } = await load()

        expect(actionsOf($)).toEqual([
          [
            'correct the date the data asset was created, which is after the date it was accepted',
            `${base}/dates/created`
          ]
        ])
      })
    })

    describe('A check that belongs to no section, such as a next review date before the last review', () => {
      const review = checksAnswer([['DATES_CONFLICT', 'nextReviewDate']])

      test('Should link to the page that records a review, which is where the next review date is changed', async () => {
        stubApi({ checks: review })

        const { $ } = await load()

        expect(actionsOf($)).toEqual([
          [
            'correct the next review date, which is before the last review',
            `${base}/review/record`
          ]
        ])
      })
    })

    test('Should say "this distribution" when the data asset does not give the name of the distribution a check is about', async () => {
      const document = readyDraft()
      for (const record of document.included) {
        if (record.type === 'distributions') {
          delete record.attributes
        }
      }
      stubApi({
        document,
        checks: checksAnswer([
          ['DISTRIBUTION_LICENCE_REQUIRED', `${apiDistribution}/licence`]
        ])
      })

      const { $ } = await load()

      expect(actionsOf($)).toEqual([
        [
          'give the distribution this distribution a licence',
          `${base}/${apiDistribution}/licence`
        ]
      ])
    })

    describe('A check the UI does not know', () => {
      test('Should show its detail as text with no link, escaped, and log its code and member only', async () => {
        const checks = checksAnswer([
          ['CATEGORY_REQUIRED', 'categories'],
          ['A_NEW_CHECK', 'aNewMember']
        ])
        const body = JSON.parse(checks[0])
        body.data.attributes.outstandingChecks[1].detail =
          'Something new is needed <script>alert(1)</script>'
        stubApi({ checks: [JSON.stringify(body), checks[1]] })

        const { response, $ } = await load()

        expect(response.statusCode).toBe(statusCodes.ok)
        expect(actionsOf($)).toEqual([
          ['add at least one category', `${base}/classification/categories`],
          ['Something new is needed <script>alert(1)</script>', null]
        ])
        expect($('main script')).toHaveLength(0)
        expect(response.payload).not.toContain('<script>alert(1)')
        expect(loggedChecks()).toEqual([
          { code: 'A_NEW_CHECK', member: 'aNewMember' }
        ])
        expect(logs.text()).not.toContain('Something new is needed')
      })

      test('Should log the member as a field of its own, cut to the characters of a member and to 100 of them, never in the message', async () => {
        const member = `distributions/a.b-c_d <script>"\\n'${'x'.repeat(150)}`
        stubApi({ checks: checksAnswer([['A_NEW_CHECK', member]]) })

        await load()

        const [entry] = logs.entries.filter(
          ({ args }) => args[0]?.publicationCheck
        )
        expect(entry.level).toBe('warn')
        expect(entry.args[1]).toBe(
          'A publication check is one the UI does not know'
        )
        expect(entry.args[0].publicationCheck.member).toHaveLength(100)
        expect(entry.args[0].publicationCheck.member).toMatch(/^[\w/.-]{100}$/)
        expect(entry.args[0].publicationCheck.member).toBe(
          `distributions/a.b-c_dscriptn${'x'.repeat(72)}`
        )
        expect(entry.args[1]).not.toContain('A_NEW_CHECK')
      })
    })

    test('Should have no accessibility problems', async () => {
      stubApi()

      const { response } = await load()

      await expectNoAccessibilityViolations(response.payload)
    })

    test('Should have no accessibility problems with an action that has no link', async () => {
      stubApi({ checks: checksAnswer([['A_NEW_CHECK', 'aNewMember']]) })

      const { response } = await load()

      await expectNoAccessibilityViolations(response.payload)
    })
  })

  describe('Nothing is outstanding (criteria 12 and 13)', () => {
    function stubReady({ recommendations = [], ...rest } = {}) {
      stubApi({
        document: readyDraft(),
        checks: checksAnswer([], recommendations),
        ...rest
      })
    }

    test('Should say what will be published, a card for each section and the button that says what it does', async () => {
      stubReady()

      const { response, $ } = await load()

      expect(response.statusCode).toBe(statusCodes.ok)
      expect($('title').text()).toContain(
        `Check before you publish ${readyTitle} – Livestock Data Catalogue`
      )
      expect(normalise($('h1').text())).toBe(
        `Check before you publish ${readyTitle}`
      )
      expect(Object.keys(cardsOf($))).toEqual([
        'About the data asset',
        'Categories, keywords and jurisdictions',
        'Status and updates',
        'Access rights and provenance',
        'Dates and coverage',
        'Who is responsible',
        'Distribution: Example Movements API',
        'Distribution: Example Movements Events',
        'Information asset',
        'Related resources',
        'Review'
      ])
      expect(normalise($('main h2').text())).toContain('Publish the data asset')
      expect(normalise($('main h2 + p').text())).toBe(
        'When you publish it, everyone who uses the catalogue can find it and see these details.'
      )
      expect(normalise($('main form button').text())).toBe('Publish data asset')
      expect($('main form').attr('method')).toBe('post')
      expect($('main form').attr('action')).toBe(publishAddress)
      expect($('main form').attr('novalidate')).toBeDefined()
    })

    test('Should carry the CSRF token and the revision the page was read at, and nothing that could set a publication state', async () => {
      stubReady()

      const { $ } = await load()

      expect($('input[name="crumb"]').attr('value')).toBeTruthy()
      expect($('input[name="revision"]').attr('value')).toBe('3')
      expect(
        $('main form input')
          .toArray()
          .map((input) => $(input).attr('name'))
          .sort()
      ).toEqual(['crumb', 'revision'])
    })

    test('Should give every answer a Change link that returns here after saving, and the answers as names', async () => {
      stubReady()

      const { $ } = await load()

      const cards = cardsOf($)
      expect(
        cards['About the data asset'].find(({ key }) => key === 'Title')
      ).toEqual({
        key: 'Title',
        value: readyTitle,
        change: `${base}/about/title?return=publish`,
        hidden: 'title (About the data asset)'
      })
      const dates = cards['Dates and coverage'].find(
        ({ key }) => key === 'Created'
      )
      expect(dates.change).toBe(`${base}/dates/created?return=publish`)
      const delivery = cards['Who is responsible'].find(
        ({ key }) => key === 'Delivery group'
      )
      expect(delivery.value).toBe('Example Delivery Group')
      expect(delivery.change).toBe(
        `${base}/responsibility/delivery-group?return=publish`
      )
      const licence = cards['Distribution: Example Movements API'].find(
        ({ key }) => key === 'Licence'
      )
      expect(licence.change).toBe(
        `${base}/${apiDistribution}/licence?return=publish`
      )
      expect(licence.hidden).toBe(
        'licence (Distribution: Example Movements API)'
      )
      const information = cards['Information asset'].find(
        ({ key }) => key === 'Information asset'
      )
      expect(information.change).toBe(
        `${base}/information-asset/choose?return=publish`
      )
      // Nothing outstanding, so no answer is a link to a question
      expect(
        $('main .govuk-summary-list__value a[href*="return=publish"]')
      ).toHaveLength(0)
      for (const card of Object.values(cards)) {
        for (const { change } of card) {
          if (change) {
            expect(change).toMatch(/\?return=publish$/)
          }
        }
      }
    })

    test('Should show who is responsible, with a link to change them where it is done', async () => {
      stubReady()

      const { $ } = await load()

      const rows = cardsOf($)['Who is responsible']
      expect(rows.map(({ key }) => key)).toEqual([
        'Delivery group',
        'Data owner',
        'Data stewards',
        'Data custodians'
      ])
      expect(rows.find(({ key }) => key === 'Data owner').value).toContain(
        'Example Owner'
      )
      expect(rows.find(({ key }) => key === 'Data stewards').value).toContain(
        'Example Steward'
      )
      expect(
        rows.find(({ key }) => key === 'Data stewards').value
      ).not.toContain('Example Previous Steward')
      expect(rows.find(({ key }) => key === 'Data custodians').value).toBe(
        'Example Custodian Agency'
      )
      const card = $('.govuk-summary-card').filter(
        (_i, element) =>
          normalise(
            $(element).find('.govuk-summary-card__title').first().text()
          ) === 'Who is responsible'
      )
      expect(card.find('.govuk-summary-card__actions a').attr('href')).toBe(
        `${base}/responsibility`
      )
    })

    test('Should say so when nobody is responsible yet and there is no delivery group, and leave out related resources when there are none', async () => {
      const document = readyDraft()
      const { relationships } = document.data
      relationships.governanceAssignments.data = []
      relationships.custodians.data = []
      relationships.dataAssetRelationships.data = []
      delete relationships.deliveryGroup
      stubApi({ document, checks: checksAnswer() })

      const { $ } = await load()

      const cards = cardsOf($)
      expect(
        cards['Who is responsible'].map(({ key, value }) => [key, value])
      ).toEqual([
        ['Delivery group', 'None'],
        ['Data owner', 'Not provided'],
        ['Data stewards', 'Not provided'],
        ['Data custodians', 'Not provided']
      ])
      expect(Object.keys(cards)).not.toContain('Related resources')
    })

    test('Should show each related resource under how it is related, as a link only for an https address', async () => {
      stubReady()

      const { $ } = await load()

      const rows = cardsOf($)['Related resources']
      expect(rows).toHaveLength(5)
      expect(rows.every(({ key }) => key !== '')).toBe(true)
      const links = $(
        '.govuk-summary-card:contains("Related resources") .govuk-summary-list__value a'
      )
        .toArray()
        .map((link) => $(link).attr('href'))
      expect(links).toEqual(['https://www.example.gov.uk/guidance'])
    })

    test('Should show the problem page when the data asset has no revision to publish at', async () => {
      stubReady({
        overrides: {
          [`GET ${dataAssetPath}`]: (request) =>
            new URL(request.url).searchParams.get('include') === 'distributions'
              ? dataAssetAnswer(readyDraft())
              : [
                  JSON.stringify(readyDraft()),
                  {
                    status: 200,
                    headers: { 'content-type': 'application/vnd.api+json' }
                  }
                ]
        }
      })

      const { response, $ } = await load()

      expect(response.statusCode).toBeGreaterThanOrEqual(
        statusCodes.internalServerError
      )
      expect(normalise($('h1').text())).toBe(problemTitle)
    })

    test('Should say a data custodian is recommended, and that publishing is still possible, when the API recommends one (criterion 12)', async () => {
      stubReady({
        recommendations: [['DATA_CUSTODIAN_RECOMMENDED', 'custodians']]
      })

      const { $ } = await load()

      const inset = $('main .govuk-inset-text')
      expect(inset).toHaveLength(1)
      expect(normalise(inset.text())).toBe(
        'A data custodian is recommended. You can still publish without one.'
      )
      expect(normalise($('main form button').text())).toBe('Publish data asset')
    })

    test('Should show no recommendation when the API gives none', async () => {
      stubReady()

      const { $ } = await load()

      expect($('main .govuk-inset-text')).toHaveLength(0)
    })

    test('Should read the data asset with only what the page needs, once to check access and once for the cards', async () => {
      stubReady()

      await load()

      const reads = backendRequests()
        .filter(
          (request) =>
            request.method === 'GET' &&
            new URL(request.url).pathname === dataAssetPath
        )
        .map((request) => new URL(request.url).searchParams.get('include'))
      expect(reads[0]).toBe('distributions')
      expect(reads[1].split(',')).toEqual(
        expect.arrayContaining([
          'organisation',
          'distributions',
          'governanceAssignments.person',
          'dataAssetRelationships.target',
          'approvedBy'
        ])
      )
      expect(reads[1].length).toBeLessThanOrEqual(400)
    })

    test('Should have no accessibility problems', async () => {
      stubReady({
        recommendations: [['DATA_CUSTODIAN_RECOMMENDED', 'custodians']]
      })

      const { response } = await load()

      await expectNoAccessibilityViolations(response.payload)
    })

    test('Should follow a Change link to its question and come back here after saving (criterion 11)', async () => {
      const state = stubQuestionApi({
        document: readyDraft(),
        overrides: {
          [`GET ${checksPath}`]: () => checksAnswer(),
          'GET /v1/publication-states': () => publicationStatesAnswer()
        }
      })
      const browser = createBrowser(server)

      const check = await browser.get(publishAddress)
      const href = check
        .$('a[href$="/about/title?return=publish"]')
        .attr('href')
      const question = await browser.get(href)
      const saved = await browser.post(`${base}/about/title`, {
        revision: '3',
        return: 'publish',
        titleName: 'Another title'
      })

      expect(question.$('input[name="return"]').attr('value')).toBe('publish')
      expect(question.$('.govuk-back-link').attr('href')).toBe(publishAddress)
      expect(saved.response.statusCode).toBe(statusCodes.seeOther)
      expect(saved.response.headers.location).toBe(publishAddress)
      expect(state.patches).toBe(1)
    })
  })

  describe('Where it is reached from', () => {
    test('Should be the link "Check and publish" on the overview once every required section is complete', async () => {
      stubApi({
        document: readyDraft(),
        checks: checksAnswer()
      })
      const { $ } = await load(base)

      const link = $('.govuk-task-list a').filter(
        (_i, anchor) => normalise($(anchor).text()) === 'Check and publish'
      )
      expect(link.attr('href')).toBe(publishAddress)
    })
  })

  describe('Who can see it (criteria 2, 3 and 24)', () => {
    test('Should show a catalogue user "Page not found", and read nothing', async () => {
      stubApi({ roles: ['CatalogueUser'] })

      const { response, $ } = await load()

      expect(response.statusCode).toBe(statusCodes.notFound)
      expect(normalise($('h1').text())).toBe(notFoundTitle)
      expect(callsExceptMe()).toHaveLength(0)
    })

    test('Should show "Page not found" for a data asset the user does not manage, and read no more than the data asset', async () => {
      stubApi({
        document: draftDocument({
          permissions: { canManage: false, canPublish: false }
        })
      })

      const { response, $ } = await load()

      expect(response.statusCode).toBe(statusCodes.notFound)
      expect(normalise($('h1').text())).toBe(notFoundTitle)
      expect($('main').text()).not.toContain(draftTitle)
      expect(logs.text()).toContain('manage-page-refused')
      expect(
        callsExceptMe().map((request) => new URL(request.url).pathname)
      ).toEqual([dataAssetPath])
    })

    test('Should show "Page not found" when the API refuses the approver to someone who does not manage the data asset', async () => {
      stubApi({
        document: readyDraft(),
        checks: checksAnswer(),
        overrides: {
          [`GET ${dataAssetPath}`]: (request) =>
            new URL(request.url).searchParams.get('include') === 'distributions'
              ? dataAssetAnswer(readyDraft())
              : apiError(400, 'INVALID_QUERY_PARAMETER')
        }
      })

      const { response, $ } = await load()

      expect(response.statusCode).toBe(statusCodes.notFound)
      expect(normalise($('h1').text())).toBe(notFoundTitle)
      expect(logs.text()).toContain('manage-page-refused')
    })

    test.each(['PUBLISHED', 'DEPRECATED', 'RETIRED'])(
      'Should show "Page not found" for a data asset that is %s, because only a draft can be published',
      async (state) => {
        stubApi({
          document: completeDocument({
            state,
            permissions: { canPublish: false }
          })
        })

        const { response, $ } = await load()

        expect(response.statusCode).toBe(statusCodes.notFound)
        expect(normalise($('h1').text())).toBe(notFoundTitle)
      }
    )

    test.each([
      ['NOT_FOUND', statusCodes.notFound],
      ['FORBIDDEN', statusCodes.forbidden]
    ])(
      'Should show "Page not found" when the API says %s',
      async (code, status) => {
        stubApi({
          overrides: { [`GET ${dataAssetPath}`]: () => apiError(status, code) }
        })

        const { response, $ } = await load()

        expect(response.statusCode).toBe(statusCodes.notFound)
        expect(normalise($('h1').text())).toBe(notFoundTitle)
      }
    )

    test('Should show "Page not found" when the API says the checks are not for the user', async () => {
      stubApi({
        overrides: {
          [`GET ${checksPath}`]: () => apiError(403, 'FORBIDDEN')
        }
      })

      const { response } = await load()

      expect(response.statusCode).toBe(statusCodes.notFound)
    })

    test.each(['da11111', 'DA1111', 'DA1111I', 'DA11111X', '%2e%2e'])(
      'Should show "Page not found" for the identifier %s, with no call to the API',
      async (bad) => {
        stubApi()

        const { response } = await load(`/manage/data-assets/${bad}/publish`)

        expect(response.statusCode).toBe(statusCodes.notFound)
        expect(callsExceptMe()).toHaveLength(0)
      }
    )

    test('Should send someone who is not signed in to sign in', async () => {
      stubApi()

      const { response } = await load(publishAddress, null)

      expect([statusCodes.found, statusCodes.seeOther]).toContain(
        response.statusCode
      )
      expect(response.headers.location).toContain('/auth/sign-in')
      expect(callsExceptMe()).toHaveLength(0)
    })

    test('Should show an administrator who manages the data asset the page', async () => {
      stubApi({
        roles: ['Administrator'],
        document: draftDocument({
          permissions: { canPublish: true, canAssignRoles: true }
        })
      })

      const { response } = await load()

      expect(response.statusCode).toBe(statusCodes.ok)
    })
  })

  describe('When the API cannot help', () => {
    test.each([
      ['the data asset', `GET ${dataAssetPath}`],
      ['the publication checks', `GET ${checksPath}`]
    ])(
      'Should show the problem page when %s cannot be read',
      async (_what, key) => {
        stubApi({ overrides: { [key]: () => apiError(500, 'UNEXPECTED') } })

        const { response, $ } = await load()

        expect(response.statusCode).toBe(statusCodes.serviceUnavailable)
        expect(normalise($('h1').text())).toBe(problemTitle)
      }
    )

    test('Should show the problem page when what the checks say is not what the UI reads', async () => {
      stubApi({
        overrides: {
          [`GET ${checksPath}`]: () => dataAssetAnswer({ data: {} })
        }
      })

      const { response, $ } = await load()

      expect(response.statusCode).toBeGreaterThanOrEqual(
        statusCodes.internalServerError
      )
      expect(normalise($('h1').text())).toBe(problemTitle)
    })

    test('Should show the problem page when the names of the answers cannot be read', async () => {
      stubApi({
        document: readyDraft(),
        checks: checksAnswer(),
        overrides: {
          'GET /v1/security-classifications': () => apiError(500, 'UNEXPECTED')
        }
      })

      const { response, $ } = await load()

      expect(response.statusCode).toBe(statusCodes.serviceUnavailable)
      expect(normalise($('h1').text())).toBe(problemTitle)
    })
  })

  describe('A page of the registry that is not built', () => {
    test('Should still list the actions, with no link for a page that is not built', async () => {
      const restore = markNotBuilt('classification/categories')
      try {
        stubApi({ checks: checksAnswer([['CATEGORY_REQUIRED', 'categories']]) })

        const { $ } = await load()

        expect(actionsOf($)).toEqual([['add at least one category', null]])
      } finally {
        restore()
      }
    })

    test('Should leave out the Change link of a question that is not built, and the card of a section that is not built', async () => {
      const restore = markNotBuilt('about/title', 'responsibility')
      try {
        stubApi({ document: readyDraft(), checks: checksAnswer() })

        const { $ } = await load()

        const cards = cardsOf($)
        expect(
          cards['About the data asset'].find(({ key }) => key === 'Title')
            .change
        ).toBeUndefined()
        expect(Object.keys(cards)).not.toContain('Who is responsible')
        expect(Object.keys(cards)).toContain(
          'Distribution: Example Movements API'
        )
      } finally {
        restore()
      }
    })
  })
})
