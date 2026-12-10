import { statusCodes } from '#/server/common/constants/status-codes.js'
import { clearRecordNamesCache } from '#/server/common/helpers/catalogue-api/record-names.js'
import { clearReferenceDataCache } from '#/server/common/helpers/catalogue-api/reference-data.js'
import { createServer } from '#/server/server.js'
import { captureLogs, normalise } from '#/test-helpers/admin.js'
import { expectNoAccessibilityViolations } from '#/test-helpers/axe.js'
import { createBrowser } from '#/test-helpers/browser.js'
import { backendRequests, stubBackend } from '#/test-helpers/catalogue-api.js'
import {
  dataServicesPath,
  distributionsAddress,
  distributionsDocument,
  ids,
  stubDistributionApi
} from '#/test-helpers/distributions.js'
import {
  checksAnswer,
  checksPath,
  dataAssetAnswer,
  dataAssetPath,
  draftDocument,
  identifier
} from '#/test-helpers/manage-data-asset.js'
import {
  manageHandlers,
  publicationStatesAnswer
} from '#/test-helpers/manage.js'
import { stubPublishApi } from '#/test-helpers/publishing.js'
import {
  assignmentsPath,
  dateBoxes,
  people,
  responsibilityAddress,
  responsibilityDocument,
  stubResponsibilityApi,
  submitForm
} from '#/test-helpers/responsibility.js'

/**
 * A data asset with no data steward (LDATSPR-68): the service seeds a starting
 * record as a Draft with no governance assignments, and only a catalogue
 * administrator can manage it. Nothing may assume there is a steward or a data
 * owner, and the administrator must be able to add them.
 */

const base = `/manage/data-assets/${identifier}`
const administrator = { roles: ['Administrator'] }
const administratorPermissions = {
  canAssignRoles: true,
  canPublish: true
}
const noOwnerOrSteward = [
  ['DATA_OWNER_REQUIRED', 'governanceAssignments'],
  ['DATA_STEWARD_REQUIRED', 'governanceAssignments']
]

/** A starting record as the service seeds it: no steward, owner or custodian */
const seededDraft = () =>
  draftDocument({
    assignments: [],
    permissions: administratorPermissions
  })

describe('A data asset with no data steward, for a catalogue administrator', () => {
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

  describe('The overview', () => {
    function stubOverview() {
      stubBackend(
        manageHandlers(
          {
            [`GET ${dataAssetPath}`]: () => dataAssetAnswer(seededDraft()),
            [`GET ${checksPath}`]: () => checksAnswer(noOwnerOrSteward),
            'GET /v1/publication-states': () => publicationStatesAnswer()
          },
          administrator
        )
      )
    }

    test('Should show the data asset and its tasks, with Who is responsible not yet started, and no sign that a steward is expected', async () => {
      stubOverview()

      const { response, $ } = await createBrowser(server).get(base)

      expect(response.statusCode).toBe(statusCodes.ok)
      expect(normalise($('h1').text())).toBe('Example Draft Movements')
      const responsible = $('.govuk-task-list__item')
        .toArray()
        .map((item) => normalise($(item).text()))
        .find((text) => text.startsWith('Who is responsible'))
      expect(responsible).toContain('Not yet started')
      // Only a data steward is told to ask for an owner, and no text expects
      // a steward to exist
      const text = normalise($('main').text())
      expect(text).not.toContain('Ask a catalogue administrator')
      expect(text).not.toContain('You need a data owner before you can publish')
      expect(text).not.toContain('Example Steward')
      await expectNoAccessibilityViolations(response.payload)
    })
  })

  describe('Who is responsible', () => {
    function stubSummary() {
      return stubResponsibilityApi({
        document: responsibilityDocument({
          assignments: [],
          custodians: [],
          hasDeliveryGroup: false,
          state: 'DRAFT'
        })
      })
    }

    test('Should show no one against the data owner, the data stewards and the data custodians, and offer to add each', async () => {
      stubSummary()

      const { response, $ } = await createBrowser(server).get(
        responsibilityAddress
      )

      expect(response.statusCode).toBe(statusCodes.ok)
      const cards = Object.fromEntries(
        $('.govuk-summary-card')
          .toArray()
          .map((card) => [
            normalise($(card).find('.govuk-summary-card__title').text()),
            {
              text: normalise(
                $(card).find('.govuk-summary-card__content').text()
              ),
              actions: $(card)
                .find('.govuk-summary-card__actions a')
                .toArray()
                .map((link) => normalise($(link).text()))
            }
          ])
      )
      for (const title of ['Data owner', 'Data stewards', 'Data custodians']) {
        expect(cards[title].text, title).toContain('None added')
      }
      expect(cards['Data owner'].actions).toEqual([
        'Add a data owner (Data owner)'
      ])
      expect(cards['Data stewards'].actions).toEqual([
        'Add a data steward (Data stewards)'
      ])
      expect(cards['Data custodians'].actions).toEqual([
        'Add a data custodian (Data custodians)'
      ])
      await expectNoAccessibilityViolations(response.payload)
    })

    test('Should let the administrator add the first data steward, sending the assignment and the revision the page was opened at', async () => {
      const state = stubSummary()
      const address = `${responsibilityAddress}/data-steward/add`

      const { response } = await submitForm(server, address, {
        person: people.newcomer,
        ...dateBoxes('effectiveFromDate', '1', '12', '2026')
      })

      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(response.headers.location).toBe(responsibilityAddress)
      const [post] = state.requests
      expect(post).toMatchObject({
        method: 'POST',
        path: assignmentsPath,
        ifMatch: '"3"'
      })
      expect(post.document.data.relationships.governanceRole.data.id).toBe(
        'DATA_STEWARD'
      )
    })
  })

  describe('Check and publish', () => {
    test('Should say a data owner and a data steward are needed, and link the administrator to the pages that add them', async () => {
      stubPublishApi({
        document: seededDraft(),
        checks: noOwnerOrSteward,
        ...administrator
      })

      const { response, $ } = await createBrowser(server).get(`${base}/publish`)

      expect(response.statusCode).toBe(statusCodes.ok)
      const actions = $('main ul.govuk-list--bullet li')
        .toArray()
        .map((item) => [
          normalise($(item).text()),
          $(item).find('a').attr('href')
        ])
      expect(actions).toEqual([
        ['add a data owner', `${base}/responsibility/data-owner/add`],
        ['add a data steward', `${base}/responsibility/data-steward/add`]
      ])
      expect($('main button')).toHaveLength(0)
      await expectNoAccessibilityViolations(response.payload)
    })
  })

  describe('For someone who may not manage it', () => {
    const addDataService = `${distributionsAddress}/${ids.api}/add-data-service`
    const refusedBy = {
      canManage: false,
      canAssignRoles: false,
      canPublish: false,
      canDeprecate: false,
      canRetire: false,
      canDelete: false
    }

    function stubSeeded({ roles, permissions }) {
      const document = distributionsDocument()
      document.data.relationships.governanceAssignments = { data: [] }
      document.included = document.included.filter(
        ({ type }) => type !== 'dataAssetGovernanceAssignments'
      )
      if (permissions === undefined) {
        delete document.data.meta.permissions
      } else {
        document.data.meta.permissions = permissions
      }
      return stubDistributionApi({ document, roles })
    }

    const dataServicePosts = () =>
      backendRequests().filter(
        ({ method, url }) =>
          method === 'POST' && new URL(url).pathname === dataServicesPath
      )

    // Every change that reached the API, which is none for a refused user
    const changesSent = () =>
      backendRequests().filter(
        ({ method, url }) =>
          method !== 'GET' && new URL(url).pathname !== '/v1/me'
      )

    /** The overview, the page to add a steward, the form to add a data service and its POST */
    async function visitAll(browser) {
      const overview = await browser.get(base)
      const addSteward = await browser.get(
        `${responsibilityAddress}/data-steward/add`
      )
      const form = await browser.get(addDataService)
      const post = await browser.post(addDataService, {
        revision: '3',
        titleName: 'Example Service',
        endpointReference: ''
      })

      return [overview, addSteward, form, post]
    }

    test.each([
      [
        'a data steward the API says cannot manage it',
        ['DataSteward'],
        refusedBy
      ],
      ['a catalogue user', ['CatalogueUser'], refusedBy],
      ['a data steward when the API gives no permissions', ['DataSteward']]
    ])(
      'Should show "Page not found" to %s on the overview, the page to add a data steward and the form to add a data service, and add no data service',
      async (_who, roles, permissions) => {
        stubSeeded({ roles, permissions })
        const browser = createBrowser(server)
        await browser.get('/privacy')

        for (const { response, $ } of await visitAll(browser)) {
          expect(response.statusCode).toBe(statusCodes.notFound)
          expect(normalise($('h1').text())).toBe('Page not found')
        }
        expect(dataServicePosts()).toHaveLength(0)
        expect(changesSent()).toHaveLength(0)
      }
    )

    test('Should refuse a data steward when the API says canManage is the text "true", not true, as the problem page, and add no data service', async () => {
      stubSeeded({
        roles: ['DataSteward'],
        permissions: { ...refusedBy, canManage: 'true' }
      })
      const browser = createBrowser(server)
      await browser.get('/privacy')

      const [overview, addSteward, form, post] = await visitAll(browser)

      // The response check refuses an answer that is not what the contract
      // says, so the pages that read the data asset fail closed. The page to
      // add a steward is for an administrator, and is refused before any call
      for (const { response, $ } of [overview, form, post]) {
        expect(response.statusCode).toBe(statusCodes.badGateway)
        expect(normalise($('h1').text())).toBe(
          'Sorry, there is a problem with the service'
        )
      }
      expect(addSteward.response.statusCode).toBe(statusCodes.notFound)
      expect(dataServicePosts()).toHaveLength(0)
      expect(changesSent()).toHaveLength(0)
    })
  })
})
