import { statusCodes } from '#/server/common/constants/status-codes.js'
import { clearRecordNamesCache } from '#/server/common/helpers/catalogue-api/record-names.js'
import { clearReferenceDataCache } from '#/server/common/helpers/catalogue-api/reference-data.js'
import { createServer } from '#/server/server.js'
import { captureLogs, normalise } from '#/test-helpers/admin.js'
import { expectNoAccessibilityViolations } from '#/test-helpers/axe.js'
import { createBrowser } from '#/test-helpers/browser.js'
import { stubBackend } from '#/test-helpers/catalogue-api.js'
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
      expect($('.govuk-inset-text')).toHaveLength(0)
      expect(normalise($('main').text())).not.toContain('undefined')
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
      expect(cards['Data stewards'].text).toContain('None added')
      expect(cards['Data stewards'].actions).toEqual([
        'Add a data steward (Data stewards)'
      ])
      expect(cards['Data owner'].actions).toEqual([
        'Add a data owner (Data owner)'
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
})
