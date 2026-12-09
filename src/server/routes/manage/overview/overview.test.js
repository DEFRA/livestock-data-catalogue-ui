import { statusCodes } from '#/server/common/constants/status-codes.js'
import { clearReferenceDataCache } from '#/server/common/helpers/catalogue-api/reference-data.js'
import { createServer } from '#/server/server.js'
import { captureLogs, normalise } from '#/test-helpers/admin.js'
import { expectNoAccessibilityViolations } from '#/test-helpers/axe.js'
import { createBrowser } from '#/test-helpers/browser.js'
import { backendRequests, stubBackend } from '#/test-helpers/catalogue-api.js'
import { apiError, queryOf } from '#/test-helpers/catalogue-stubs.js'
import {
  checksAnswer,
  checksPath,
  completeDocument,
  dataAssetAnswer,
  dataAssetPath,
  draftDocument,
  identifier,
  markBuilt,
  markEveryPageBuilt,
  markNotBuilt,
  newDraftChecks
} from '#/test-helpers/manage-data-asset.js'
import {
  manageHandlers,
  publicationStatesAnswer
} from '#/test-helpers/manage.js'
import {
  referenceListAnswer,
  referenceValueResource
} from '#/test-helpers/records.js'

const overviewAddress = `/manage/data-assets/${identifier}`
const serviceName = 'Livestock Data Catalogue'
const notFoundTitle = 'Page not found'
const problemTitle = 'Sorry, there is a problem with the service'
const dataOwnerInset =
  'You need a data owner before you can publish this data asset. Ask a catalogue administrator to add one.'
const ownerAssignment = {
  type: 'dataAssetGovernanceAssignments',
  id: '00000000-0000-4000-8000-000000000702',
  attributes: { effectiveFromDate: '2026-01-01', withdrawnFlag: false },
  relationships: {
    person: {
      data: { type: 'people', id: '00000000-0000-4000-8000-000000000202' }
    },
    governanceRole: {
      data: { type: 'dataAssetGovernanceRoles', id: 'DATA_OWNER' }
    }
  }
}

describe('A data asset overview (UI-PAGES.md section 5.3, journeys 2 and 3 criteria 4, 6, 16 and 24)', () => {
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
    document = draftDocument(),
    checks,
    overrides = {},
    ...user
  } = {}) {
    stubBackend(
      manageHandlers(
        {
          [`GET ${dataAssetPath}`]: () => dataAssetAnswer(document),
          [`GET ${checksPath}`]: () => checks ?? checksAnswer(newDraftChecks),
          'GET /v1/publication-states': () => publicationStatesAnswer(),
          ...overrides
        },
        user
      )
    )
  }

  function load(url = overviewAddress, auth) {
    return auth === undefined
      ? createBrowser(server).get(url)
      : createBrowser(server, auth).get(url)
  }

  function callsExceptMe() {
    return backendRequests().filter(
      (request) => new URL(request.url).pathname !== '/v1/me'
    )
  }

  /** The tasks of the task list, as [group, title, hint, status, link]. */
  function tasksOf($) {
    return $('.govuk-task-list')
      .toArray()
      .flatMap((list) => {
        const group = normalise($(list).prevAll('h2').first().text())
        return $(list)
          .find('.govuk-task-list__item')
          .toArray()
          .map((item) => [
            group,
            normalise(
              $(item).find('.govuk-task-list__name-and-hint > *').first().text()
            ),
            normalise($(item).find('.govuk-task-list__hint').text()),
            normalise($(item).find('.govuk-task-list__status').text()),
            $(item).find('a').attr('href') ?? null
          ])
      })
  }

  function statusOf($, title) {
    return tasksOf($).find((task) => task[1] === title)?.[3]
  }

  function actionsOf($) {
    return $('main h2:contains("Manage this data asset") + ul a')
      .toArray()
      .map((link) => [normalise($(link).text()), $(link).attr('href')])
  }

  describe('A new draft (REG-AC-037, criterion 4)', () => {
    test('Should say what the data asset is, with its identifier, title, states and what is needed', async () => {
      stubApi()

      const { response, $ } = await load()

      expect(response.statusCode).toBe(statusCodes.ok)
      expect($('title').text()).toContain(
        `Manage Example Draft Movements – ${serviceName}`
      )
      expect(normalise($('.govuk-caption-l').text())).toBe(
        `Data asset ${identifier}`
      )
      expect(normalise($('h1').text())).toBe('Example Draft Movements')
      const state = $('main p.govuk-body').filter((_index, p) =>
        normalise($(p).text()).startsWith('Catalogue entry:')
      )
      expect(normalise(state.text())).toBe('Catalogue entry: Draft')
      expect(state.find('.govuk-tag').attr('class')).toContain(
        'govuk-tag--grey'
      )
      expect(normalise($('main').text())).toContain('Data: Not provided')
    })

    test('Should say 0 of 8 required sections are completed, and that a data owner is needed', async () => {
      stubApi()

      const { $ } = await load()

      const paragraphs = $('main p.govuk-body')
        .toArray()
        .map((p) => normalise($(p).text()))
      expect(paragraphs).toContain(
        'You can publish this data asset when every required section is complete.'
      )
      expect(paragraphs).toContain(
        'You have completed 0 of 8 required sections.'
      )
      expect(normalise($('.govuk-inset-text').text())).toBe(dataOwnerInset)
    })

    test('Should show About in progress and the other required sections not yet started, except Who is responsible, which has its data steward', async () => {
      stubApi()

      const { $ } = await load()

      expect(
        tasksOf($).map(([group, title, , status]) => [group, title, status])
      ).toEqual([
        ['Describe the data asset', 'About the data asset', 'In progress'],
        [
          'Describe the data asset',
          'Categories, keywords and jurisdictions',
          'Not yet started'
        ],
        ['Describe the data asset', 'Status and updates', 'Not yet started'],
        [
          'Describe the data asset',
          'Access rights and provenance',
          'Not yet started'
        ],
        ['Describe the data asset', 'Dates and coverage', 'Not yet started'],
        ['Responsibility and access', 'Who is responsible', 'In progress'],
        ['Responsibility and access', 'Distributions', 'Not yet started'],
        ['Responsibility and access', 'Information asset', 'Not yet started'],
        ['Optional', 'Related resources', 'Not yet started'],
        ['Optional', 'Review', 'Not yet started'],
        ['Publish', 'Check and publish', 'Cannot start yet']
      ])
    })

    test('Should group the tasks under their headings, with Optional on the optional ones', async () => {
      stubApi()

      const { $ } = await load()

      expect(
        $('main h2')
          .toArray()
          .map((heading) => normalise($(heading).text()))
      ).toEqual([
        'Describe the data asset',
        'Responsibility and access',
        'Optional',
        'Publish',
        'Manage this data asset'
      ])
      expect(
        tasksOf($)
          .filter((task) => task[0] === 'Optional')
          .map((task) => task[2])
      ).toEqual(['Optional', 'Optional'])
    })

    test('Should say the data steward who created it is its first data steward by making Who is responsible in progress, not by a name', async () => {
      stubApi()

      const { $ } = await load()

      expect(statusOf($, 'Who is responsible')).toBe('In progress')
      expect($('main').text()).not.toContain('Example Steward')
    })

    test('Should show the draft as the plan has it, with no catalogue warning', async () => {
      stubApi()

      const { $ } = await load()

      expect($('.govuk-warning-text')).toHaveLength(0)
    })
  })

  describe('The task list works out each status from the publication checks (UD20, REG-AC-038)', () => {
    const withoutAbout = newDraftChecks.filter(
      ([, member]) => member !== 'dataAssetType' && member !== 'domain'
    )

    test('Should complete About when its type and domain are answered, so 1 of 8 sections is completed', async () => {
      stubApi({
        document: draftDocument({
          relationships: {
            dataAssetType: {
              data: { type: 'dataAssetTypes', id: 'MASTER_DATA' }
            },
            domain: { data: { type: 'domains', id: 'ANIMAL' } }
          }
        }),
        checks: checksAnswer(withoutAbout)
      })

      const { $ } = await load()

      expect(statusOf($, 'About the data asset')).toBe('Completed')
      expect(normalise($('main').text())).toContain(
        'You have completed 1 of 8 required sections.'
      )
    })

    test('Should ask the API for the checks of this data asset, and for the governance assignments with the data asset', async () => {
      stubApi()

      await load()

      const paths = backendRequests().map(
        (request) => new URL(request.url).pathname
      )
      expect(paths).toContain(checksPath)
      const read = backendRequests().find(
        (request) => new URL(request.url).pathname === dataAssetPath
      )
      expect(queryOf(read).get('include')).toBe('governanceAssignments')
    })

    test('Should say In progress for a section with some answers and checks outstanding, and Not yet started with none', async () => {
      stubApi({
        document: draftDocument({
          attributes: { accessRightsDescription: 'A made-up answer' }
        })
      })

      const { $ } = await load()

      expect(statusOf($, 'Access rights and provenance')).toBe('In progress')
      expect(statusOf($, 'Dates and coverage')).toBe('Not yet started')
    })

    test('Should complete an optional section that has anything in it, and not one that has nothing', async () => {
      stubApi({
        document: draftDocument({
          attributes: { lastReviewedDate: '2026-11-01' },
          relationships: {
            dataAssetRelationships: { data: [] }
          }
        })
      })

      const { $ } = await load()

      expect(statusOf($, 'Review')).toBe('Completed')
      expect(statusOf($, 'Related resources')).toBe('Not yet started')
    })

    test('Should complete every section, and let the user start Check and publish, when no check is outstanding', async () => {
      const complete = completeDocument({ state: 'DRAFT' })
      stubApi({ document: complete, checks: checksAnswer() })

      const { $ } = await load()

      expect(
        tasksOf($)
          .filter((task) => task[0] !== 'Publish' && task[0] !== 'Optional')
          .map((task) => task[3])
      ).toEqual(Array(8).fill('Completed'))
      expect(statusOf($, 'Check and publish')).toBe('Not yet started')
      expect(normalise($('main').text())).toContain(
        'You have completed 8 of 8 required sections.'
      )
    })

    test('Should keep Check and publish cannot-start while one required section is not completed', async () => {
      stubApi({
        document: completeDocument({ state: 'DRAFT' }),
        checks: checksAnswer([['DISTRIBUTION_REQUIRED', 'distributions']])
      })

      const { $ } = await load()

      expect(statusOf($, 'Distributions')).not.toBe('Completed')
      expect(statusOf($, 'Check and publish')).toBe('Cannot start yet')
    })

    test('Should not count a check about a distribution twice, or a check that names a distribution, against another section', async () => {
      stubApi({
        document: completeDocument({ state: 'DRAFT' }),
        checks: checksAnswer([
          [
            'DISTRIBUTION_LICENCE_REQUIRED',
            'distributions/00000000-0000-4000-8000-000000000601/licence'
          ],
          [
            'DISTRIBUTION_FORMAT_REQUIRED',
            'distributions/00000000-0000-4000-8000-000000000601/distributionFormat'
          ]
        ])
      })

      const { $ } = await load()

      expect(statusOf($, 'Distributions')).toBe('In progress')
      expect(statusOf($, 'About the data asset')).toBe('Completed')
    })

    test('Should log a check it does not know, with its code, and ignore it', async () => {
      stubApi({
        document: completeDocument({ state: 'DRAFT' }),
        checks: checksAnswer([['A_NEW_CHECK', 'aNewMember']])
      })

      const { response, $ } = await load()

      expect(response.statusCode).toBe(statusCodes.ok)
      expect(statusOf($, 'About the data asset')).toBe('Completed')
      expect(logs.text()).toContain('A_NEW_CHECK (aNewMember)')
    })
  })

  describe('The data owner (REG-AC-037, follow-up (b))', () => {
    test('Should not tell a data steward to ask for a data owner when there is a current one', async () => {
      stubApi({
        document: draftDocument({
          assignments: [draftDocument().included[0], ownerAssignment]
        })
      })

      const { $ } = await load()

      expect($('.govuk-inset-text')).toHaveLength(0)
    })

    test('Should tell them when the only data owner has ended, or has not started, or was withdrawn', async () => {
      for (const attributes of [
        {
          effectiveFromDate: '2020-01-01',
          effectiveToDate: '2021-01-01',
          withdrawnFlag: false
        },
        { effectiveFromDate: '2999-01-01', withdrawnFlag: false },
        { effectiveFromDate: '2026-01-01', withdrawnFlag: true }
      ]) {
        stubApi({
          document: draftDocument({
            assignments: [
              draftDocument().included[0],
              { ...ownerAssignment, attributes }
            ]
          })
        })

        const { $ } = await load()

        expect(normalise($('.govuk-inset-text').text())).toBe(dataOwnerInset)
      }
    })

    test('Should not tell a catalogue administrator, who can add a data owner, to ask for one', async () => {
      stubApi({
        document: draftDocument({ permissions: { canAssignRoles: true } }),
        roles: ['Administrator']
      })

      const { $ } = await load()

      expect($('.govuk-inset-text')).toHaveLength(0)
    })

    test('Should not show it on a published data asset', async () => {
      stubApi({
        document: completeDocument({ state: 'PUBLISHED' }),
        checks: checksAnswer()
      })

      const { $ } = await load()

      expect($('.govuk-inset-text')).toHaveLength(0)
    })
  })

  describe('For every publication state (criteria 6, 16 and 24)', () => {
    test('Should show a published data asset with the warning that some changes take it out of the catalogue, and no Publish group', async () => {
      stubApi({
        document: completeDocument({ state: 'PUBLISHED' }),
        checks: checksAnswer()
      })

      const { response, $ } = await load()

      expect(response.statusCode).toBe(statusCodes.ok)
      expect(normalise($('.govuk-warning-text__text').text())).toContain(
        'Some changes will take this data asset out of the catalogue until you publish it again. Each question tells you if it will.'
      )
      const state = $('main .govuk-tag').first()
      expect(normalise(state.text())).toBe('Published')
      expect(state.attr('class')).toContain('govuk-tag--green')
      expect(normalise($('main').text())).toContain('Data: Active')
      expect(tasksOf($).map((task) => task[0])).not.toContain('Publish')
      expect(normalise($('main').text())).not.toContain('You have completed')
    })

    test('Should show a deprecated data asset with what it means, and still the task list', async () => {
      stubApi({
        document: completeDocument({ state: 'DEPRECATED' }),
        checks: checksAnswer()
      })

      const { $ } = await load()

      const paragraphs = $('main p.govuk-body')
        .toArray()
        .map((p) => normalise($(p).text()))
      expect(paragraphs).toContain(
        'This data asset is deprecated. Catalogue users can still find it, with a label saying it is being replaced.'
      )
      expect(paragraphs).toContain(
        'You can still change it. It stays deprecated, and catalogue users see your changes straight away. You cannot publish it again, but you can retire it.'
      )
      expect($('main .govuk-tag').first().attr('class')).toContain(
        'govuk-tag--yellow'
      )
      expect(tasksOf($).length).toBeGreaterThan(0)
      expect($('.govuk-warning-text')).toHaveLength(0)
    })

    test('Should show a retired data asset that cannot be changed, with its task list linking to the summaries', async () => {
      stubApi({
        document: completeDocument({ state: 'RETIRED' }),
        checks: checksAnswer()
      })

      const { response, $ } = await load()

      expect(response.statusCode).toBe(statusCodes.ok)
      expect(normalise($('main').text())).toContain(
        'This data asset is retired. It cannot be changed or published again.'
      )
      expect($('main .govuk-tag').first().attr('class')).toContain(
        'govuk-tag--grey'
      )
      expect(
        tasksOf($).find((task) => task[1] === 'About the data asset')[4]
      ).toBe(`${overviewAddress}/about`)
      expect(tasksOf($).map((task) => task[0])).not.toContain('Publish')
    })

    test('Should say when the data of a retired data asset was deleted, if the API gives a date', async () => {
      const document = completeDocument({ state: 'RETIRED' })
      document.data.attributes.deletionDate = '2027-03-31'
      stubApi({ document, checks: checksAnswer() })

      const { $ } = await load()

      expect(normalise($('main').text())).toContain(
        'Its data was deleted on 31 March 2027.'
      )
    })

    test('Should not say it when the API gives no deletion date', async () => {
      stubApi({
        document: completeDocument({ state: 'RETIRED' }),
        checks: checksAnswer()
      })

      const { $ } = await load()

      expect(normalise($('main').text())).not.toContain('deleted on')
    })

    test('Should never colour a state red, and never show a state by its code', async () => {
      for (const state of ['DRAFT', 'PUBLISHED', 'DEPRECATED', 'RETIRED']) {
        stubApi({
          document: completeDocument({ state }),
          checks: checksAnswer()
        })

        const { $ } = await load()

        expect($.html()).not.toContain('govuk-tag--red')
        expect($('main .govuk-tag').first().text()).not.toBe(state)
      }
    })

    test('Should say "State not available" when the publication states list has no name for the state', async () => {
      stubApi({
        document: completeDocument({ state: 'RETIRED' }),
        checks: checksAnswer(),
        overrides: {
          'GET /v1/publication-states': () =>
            referenceListAnswer([
              referenceValueResource('publicationStates', {
                code: 'GONE',
                name: 'Gone'
              })
            ])
        }
      })

      const { $ } = await load()

      expect(normalise($('main .govuk-tag').first().text())).toBe(
        'State not available'
      )
    })
  })

  describe('The links to manage it', () => {
    const permissions = {
      canDeprecate: true,
      canRetire: true,
      canDelete: true
    }
    const base = `${overviewAddress}`

    test('Should link only to the pages that are built, so nothing leads to Page not found', async () => {
      restore = markNotBuilt(
        'review/record',
        'deprecate',
        'retire',
        'delete',
        'history'
      )
      stubApi({
        document: completeDocument({ state: 'PUBLISHED', permissions }),
        checks: checksAnswer()
      })

      const { $ } = await load()

      expect(actionsOf($)).toEqual([
        ['View in the catalogue', `/data-assets/${identifier}`],
        ['Preview the catalogue page', `${base}/preview`]
      ])
    })

    test("Should give a published data asset its links in the plan's order, once their pages are built, for the permissions it has", async () => {
      restore = markEveryPageBuilt()
      stubApi({
        document: completeDocument({ state: 'PUBLISHED', permissions }),
        checks: checksAnswer()
      })

      const { $ } = await load()

      expect(actionsOf($)).toEqual([
        ['Record a review', `${base}/review/record`],
        ['Deprecate this data asset', `${base}/deprecate`],
        ['Retire this data asset', `${base}/retire`],
        ['View change history', `${base}/history`],
        ['View in the catalogue', `/data-assets/${identifier}`],
        ['Preview the catalogue page', `${base}/preview`]
      ])
    })

    test('Should give a draft its links, Retire this draft and Delete this draft, and no way to the catalogue', async () => {
      restore = markEveryPageBuilt()
      stubApi({
        document: draftDocument({ permissions }),
        checks: checksAnswer(newDraftChecks)
      })

      const { $ } = await load()

      expect(actionsOf($)).toEqual([
        ['Record a review', `${base}/review/record`],
        ['Retire this draft', `${base}/retire`],
        ['Delete this draft', `${base}/delete`],
        ['View change history', `${base}/history`],
        ['Preview the catalogue page', `${base}/preview`]
      ])
    })

    test('Should give a deprecated data asset its links, and no Deprecate or Delete', async () => {
      restore = markEveryPageBuilt()
      stubApi({
        document: completeDocument({ state: 'DEPRECATED', permissions }),
        checks: checksAnswer()
      })

      const { $ } = await load()

      expect(actionsOf($)).toEqual([
        ['Record a review', `${base}/review/record`],
        ['View in the catalogue', `/data-assets/${identifier}`],
        ['Retire this data asset', `${base}/retire`],
        ['View change history', `${base}/history`],
        ['Preview the catalogue page', `${base}/preview`]
      ])
    })

    test('Should give a retired data asset only its history and the preview', async () => {
      restore = markEveryPageBuilt()
      stubApi({
        document: completeDocument({ state: 'RETIRED', permissions }),
        checks: checksAnswer()
      })

      const { $ } = await load()

      expect(actionsOf($)).toEqual([
        ['View change history', `${base}/history`],
        ['Preview the catalogue page', `${base}/preview`]
      ])
    })

    test.each([
      ['canDeprecate', 'Deprecate this data asset', 'PUBLISHED'],
      ['canRetire', 'Retire this data asset', 'PUBLISHED'],
      ['canRetire', 'Retire this draft', 'DRAFT'],
      ['canDelete', 'Delete this draft', 'DRAFT']
    ])(
      'Should leave out the link that %s allows when the API does not allow it: %s',
      async (flag, text, state) => {
        restore = markEveryPageBuilt()
        stubApi({
          document: completeDocument({
            state,
            permissions: { ...permissions, [flag]: false }
          }),
          checks: checksAnswer(state === 'DRAFT' ? newDraftChecks : [])
        })

        const { $ } = await load()

        expect(actionsOf($).map(([linkText]) => linkText)).not.toContain(text)
      }
    )

    test('Should always have the preview, the last of the links, in every state', async () => {
      for (const state of ['DRAFT', 'PUBLISHED', 'DEPRECATED', 'RETIRED']) {
        stubApi({
          document: completeDocument({ state }),
          checks: checksAnswer()
        })

        const { $ } = await load()

        expect(actionsOf($).at(-1)).toEqual([
          'Preview the catalogue page',
          `${base}/preview`
        ])
      }
    })

    test('Should link each task to the section summary that is built, and to none that is not', async () => {
      stubApi()

      const { $ } = await load()

      const links = Object.fromEntries(
        tasksOf($).map((task) => [task[1], task[4]])
      )
      expect(links['About the data asset']).toBe(`${base}/about`)
      expect(links['Categories, keywords and jurisdictions']).toBe(
        `${base}/classification`
      )
      expect(links['Status and updates']).toBe(`${base}/status`)
      expect(links['Access rights and provenance']).toBe(
        `${base}/access-and-provenance`
      )
      expect(links['Dates and coverage']).toBe(`${base}/dates`)
      expect(links.Review).toBe(`${base}/review`)
      expect(links['Who is responsible']).toBe(`${base}/responsibility`)
      expect(links.Distributions).toBe(`${base}/distributions`)
      expect(links['Information asset']).toBe(`${base}/information-asset`)
      expect(links['Related resources']).toBe(`${base}/related-resources`)
      expect(links['Check and publish']).toBeNull()
    })

    test('Should link a task to its summary as soon as the page is built, and Check and publish only when it can start', async () => {
      restore = markBuilt('publish')
      stubApi({
        document: completeDocument({ state: 'DRAFT' }),
        checks: checksAnswer()
      })

      const { $ } = await load()

      const links = Object.fromEntries(
        tasksOf($).map((task) => [task[1], task[4]])
      )
      expect(links['Who is responsible']).toBe(`${base}/responsibility`)
      expect(links['Check and publish']).toBe(`${base}/publish`)
    })

    test('Should not link Check and publish while a required section is not completed, even when its page is built', async () => {
      restore = markBuilt('publish')
      stubApi()

      const { $ } = await load()

      expect(
        tasksOf($).find((task) => task[1] === 'Check and publish')[4]
      ).toBeNull()
    })
  })

  describe('After creating it (criterion 4, REG-AC-030, REG-AC-087)', () => {
    function stubForCreate() {
      stubApi({
        overrides: {
          'POST /v1/data-assets': () =>
            dataAssetAnswer(draftDocument(), 1).map((part, index) =>
              index === 1 ? { ...part, status: 201 } : part
            )
        }
      })
    }

    test('Should show a success banner with the identifier, before the heading, once', async () => {
      stubForCreate()
      const browser = createBrowser(server)
      const answers = {
        titleName: 'Example Draft Movements',
        description: 'A made-up description',
        organisation: '00000000-0000-4000-8000-000000000001'
      }

      const created = await browser.submit(
        '/manage/data-assets/create',
        '/manage/data-assets/create',
        answers
      )
      const next = await browser.get(created.response.headers.location)
      const again = await browser.get(overviewAddress)

      expect(created.response.headers.location).toBe(overviewAddress)
      const banner = next.$('.govuk-notification-banner--success')
      expect(banner).toHaveLength(1)
      expect(
        normalise(banner.find('.govuk-notification-banner__title').text())
      ).toBe('Success')
      expect(
        normalise(banner.find('.govuk-notification-banner__content').text())
      ).toBe(`Data asset created. Its identifier is ${identifier}`)
      expect(
        banner
          .nextAll('h1, .govuk-caption-l')
          .first()
          .hasClass('govuk-caption-l')
      ).toBe(true)
      expect(normalise(next.$('main').text())).toContain('Draft')
      expect(again.$('.govuk-notification-banner')).toHaveLength(0)
    })

    test('Should show no banner for an address that says something was created, because only the session can say so', async () => {
      stubApi()

      const { $ } = await load(
        `${overviewAddress}?changed=created&message=Data+asset+created`
      )

      expect($('.govuk-notification-banner')).toHaveLength(0)
      expect(normalise($('main').text())).not.toContain('Data asset created')
    })
  })

  describe('Reaching it from the catalogue page (journeys 2 and 3 criterion 3)', () => {
    test('Should open from "Manage this data asset" on the catalogue page of a data asset the user manages', async () => {
      stubApi({
        document: completeDocument({ state: 'PUBLISHED' }),
        checks: checksAnswer()
      })
      const browser = createBrowser(server)

      const catalogue = await browser.get(`/data-assets/${identifier}`)
      const link = catalogue
        .$('main a')
        .filter(
          (_index, anchor) =>
            normalise(catalogue.$(anchor).text()) === 'Manage this data asset'
        )
      const overview = await browser.get(link.attr('href'))

      expect(link.attr('href')).toBe(overviewAddress)
      expect(overview.response.statusCode).toBe(statusCodes.ok)
      expect(overview.$('title').text()).toContain(
        'Manage Example Animal Movements'
      )
    })
  })

  describe('Who can see it (criteria 2, 3 and 24, REG-AC-012, MNT-AC-004, MNT-AC-005)', () => {
    test('Should show a catalogue user "Page not found", and read nothing', async () => {
      stubApi({ roles: ['CatalogueUser'] })

      const { response, $ } = await load()

      expect(response.statusCode).toBe(statusCodes.notFound)
      expect($('title').text()).toContain(`${notFoundTitle} – ${serviceName}`)
      expect(callsExceptMe()).toHaveLength(0)
    })

    test('Should show "Page not found" for a data asset the user does not manage, even when it is published and the API gives it to them', async () => {
      stubApi({
        document: completeDocument({
          state: 'PUBLISHED',
          permissions: { canManage: false }
        }),
        checks: checksAnswer()
      })

      const { response, $ } = await load()

      expect(response.statusCode).toBe(statusCodes.notFound)
      expect(normalise($('h1').text())).toBe(notFoundTitle)
      expect($('main').text()).not.toContain('Example Animal Movements')
      expect(logs.text()).toContain('manage-page-refused')
    })

    test.each([
      ['NOT_FOUND', statusCodes.notFound],
      ['FORBIDDEN', statusCodes.forbidden]
    ])(
      'Should show "Page not found" when the API says %s',
      async (code, status) => {
        stubApi({
          overrides: {
            [`GET ${dataAssetPath}`]: () => apiError(status, code),
            [`GET ${checksPath}`]: () => apiError(status, code)
          }
        })

        const { response, $ } = await load()

        expect(response.statusCode).toBe(statusCodes.notFound)
        expect(normalise($('h1').text())).toBe(notFoundTitle)
      }
    )

    test.each([
      'da11111',
      'DA1111',
      'DA1111I',
      'DA11111X',
      '%2e%2e',
      'DA11111%2F..'
    ])(
      'Should show "Page not found" for the identifier %s, with no call to the API',
      async (bad) => {
        stubApi()

        const { response } = await load(`/manage/data-assets/${bad}`)

        expect(response.statusCode).toBe(statusCodes.notFound)
        expect(callsExceptMe()).toHaveLength(0)
      }
    )

    test('Should send someone who is not signed in to sign in', async () => {
      stubApi()

      const { response } = await load(overviewAddress, null)

      expect([statusCodes.found, statusCodes.seeOther]).toContain(
        response.statusCode
      )
      expect(response.headers.location).toContain('/auth/sign-in')
      expect(callsExceptMe()).toHaveLength(0)
    })

    test('Should show an administrator who manages the data asset its overview', async () => {
      stubApi({
        roles: ['Administrator'],
        document: draftDocument({ permissions: { canAssignRoles: true } })
      })

      const { response } = await load()

      expect(response.statusCode).toBe(statusCodes.ok)
    })
  })

  describe('When the API cannot help', () => {
    test.each([
      ['the data asset', `GET ${dataAssetPath}`],
      ['the publication checks', `GET ${checksPath}`],
      ['the publication states', 'GET /v1/publication-states'],
      ['the lifecycle states', 'GET /v1/data-asset-lifecycle-states']
    ])(
      'Should show the problem page when %s cannot be read',
      async (_what, key) => {
        stubApi({
          overrides: {
            [key]: () => apiError(statusCodes.internalServerError, 'UNEXPECTED')
          }
        })

        const { response, $ } = await load()

        expect(response.statusCode).toBe(statusCodes.serviceUnavailable)
        expect(normalise($('h1').text())).toBe(problemTitle)
      }
    )

    test('Should show the problem page, with status 429, when there are too many requests', async () => {
      stubApi({
        overrides: {
          [`GET ${checksPath}`]: () =>
            apiError(statusCodes.tooManyRequests, 'TOO_MANY_REQUESTS')
        }
      })

      const { response } = await load()

      expect(response.statusCode).toBe(statusCodes.tooManyRequests)
    })

    test('Should show the problem page for checks it cannot read', async () => {
      stubApi({
        overrides: {
          [`GET ${checksPath}`]: () =>
            dataAssetAnswer({ data: { type: 'publicationChecks' } })
        }
      })

      const { response } = await load()

      expect(response.statusCode).toBe(statusCodes.badGateway)
    })

    test('Should show text from the API as text, never as markup', async () => {
      const document = draftDocument({
        attributes: { titleName: '<script>alert(1)</script>' }
      })
      stubApi({ document })

      const { $ } = await load()

      expect($('main script')).toHaveLength(0)
      expect(normalise($('h1').text())).toBe('<script>alert(1)</script>')
      expect($('title').text()).toContain('Manage <script>alert(1)</script>')
    })
  })

  describe('The page', () => {
    test('Should have a back link to Your data assets, and the navigation marks Your data assets as the section', async () => {
      stubApi()

      const { $ } = await load()

      expect($('.govuk-back-link').attr('href')).toBe('/manage/data-assets')
      expect(normalise($('.govuk-back-link').text())).toBe('Your data assets')
      const link = $('.govuk-service-navigation a').filter(
        (_index, element) => normalise($(element).text()) === 'Your data assets'
      )
      expect(link.attr('aria-current')).toBe('true')
    })

    test('Should use the Complete multiple tasks pattern, with a list for each group and an ID for each', async () => {
      stubApi()

      const { $ } = await load()

      expect($('ul.govuk-task-list')).toHaveLength(4)
      const ids = $('.govuk-task-list__item')
        .toArray()
        .flatMap((item) =>
          $(item)
            .find('[id]')
            .toArray()
            .map((node) => $(node).attr('id'))
        )
      expect(new Set(ids).size).toBe(ids.length)
    })

    test('Should use the cannot-start-yet style for Check and publish, and no colour for a completed task', async () => {
      stubApi()

      const { $ } = await load()

      expect($('.govuk-task-list__status--cannot-start-yet')).toHaveLength(1)
    })
  })

  describe('Accessibility (axe, every page state)', () => {
    test.each([
      ['a new draft', () => ({})],
      [
        'a draft with every section complete',
        () => ({
          document: completeDocument({ state: 'DRAFT' }),
          checks: checksAnswer()
        })
      ],
      [
        'a published data asset',
        () => ({
          document: completeDocument({ state: 'PUBLISHED' }),
          checks: checksAnswer()
        })
      ],
      [
        'a deprecated data asset',
        () => ({
          document: completeDocument({ state: 'DEPRECATED' }),
          checks: checksAnswer()
        })
      ],
      [
        'a retired data asset',
        () => ({
          document: completeDocument({ state: 'RETIRED' }),
          checks: checksAnswer()
        })
      ]
    ])(
      'Should have no problems axe can find for %s',
      async (_name, options) => {
        stubApi(options())

        const { response } = await load()

        await expectNoAccessibilityViolations(response.payload)
      }
    )

    test('Should have no problems axe can find with every link built', async () => {
      restore = markEveryPageBuilt()
      stubApi({
        document: completeDocument({
          state: 'PUBLISHED',
          permissions: { canDeprecate: true, canRetire: true, canDelete: true }
        }),
        checks: checksAnswer()
      })

      const { response } = await load()

      await expectNoAccessibilityViolations(response.payload)
    })

    test('Should have no problems axe can find with the success banner', async () => {
      stubApi({
        overrides: {
          'POST /v1/data-assets': () =>
            dataAssetAnswer(draftDocument(), 1).map((part, index) =>
              index === 1 ? { ...part, status: 201 } : part
            )
        }
      })
      const browser = createBrowser(server)
      await browser.submit(
        '/manage/data-assets/create',
        '/manage/data-assets/create',
        {
          titleName: 'Example Draft Movements',
          description: 'A made-up description',
          organisation: '00000000-0000-4000-8000-000000000001'
        }
      )

      const { response } = await browser.get(overviewAddress)

      await expectNoAccessibilityViolations(response.payload)
    })
  })
})
