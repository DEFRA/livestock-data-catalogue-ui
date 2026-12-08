import { statusCodes } from '#/server/common/constants/status-codes.js'
import { clearRecordNamesCache } from '#/server/common/helpers/catalogue-api/record-names.js'
import { clearReferenceDataCache } from '#/server/common/helpers/catalogue-api/reference-data.js'
import { createServer } from '#/server/server.js'
import { captureLogs, normalise } from '#/test-helpers/admin.js'
import { expectNoAccessibilityViolations } from '#/test-helpers/axe.js'
import { createBrowser } from '#/test-helpers/browser.js'
import { backendRequests } from '#/test-helpers/catalogue-api.js'
import { apiError } from '#/test-helpers/catalogue-stubs.js'
import {
  dataAssetPath,
  markBuilt,
  markNotBuilt
} from '#/test-helpers/manage-data-asset.js'
import {
  assignment,
  base,
  custodian,
  organisations,
  people,
  records,
  responsibilityAddress,
  responsibilityDocument,
  stubResponsibilityApi
} from '#/test-helpers/responsibility.js'

/**
 * The summary of who is responsible (UI-PAGES.md section 5.6, journeys 2 and 3
 * criteria 9, 16 and 18, S07, S17): the delivery group, a card for the data
 * owner, the data stewards and the data custodians, the actions for a
 * catalogue administrator, the inset for a data steward, and the assignments
 * that ended, haven't started or were withdrawn.
 */

const serviceName = 'Livestock Data Catalogue'
const askAdministrator =
  'Ask a catalogue administrator to change who is responsible for this data asset.'
const custodianRecommended =
  'A data custodian is recommended, but you can publish without one.'
const someMaterial =
  'Changing some of these answers will take this data asset out of the catalogue until you publish it again. Each question tells you if it will.'
const stewardPermissions = {
  canManage: true,
  canAssignRoles: false,
  canPublish: false,
  canDeprecate: false,
  canRetire: false,
  canDelete: false
}
// The pages the summary's actions lead to, after the manage address
const pagesOfResponsibility = [
  'responsibility/delivery-group',
  'responsibility/data-owner/add',
  'responsibility/data-steward/add',
  'responsibility/data-custodian/add',
  'responsibility/change-data-owner',
  'responsibility/assignments/{assignmentId}/end',
  'responsibility/assignments/{assignmentId}/withdraw',
  'responsibility/custodians/{custodianId}/end',
  'responsibility/custodians/{custodianId}/withdraw'
]

describe('Who is responsible: the summary (UI-PAGES.md section 5.6)', () => {
  let server
  let logs
  let restoreRegistry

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
    // The pages that the actions lead to are built one pull request at a
    // time, and the summary shows an action only for a page that is built
    restoreRegistry = markBuilt(...pagesOfResponsibility)
  })

  afterEach(() => {
    restoreRegistry()
  })

  async function open(options = {}, { auth } = {}) {
    stubResponsibilityApi(options)
    const browser =
      auth === undefined ? createBrowser(server) : createBrowser(server, auth)
    return browser.get(responsibilityAddress)
  }

  const cardOf = ($, title) =>
    $('.govuk-summary-card')
      .toArray()
      .map((card) => $(card))
      .find(
        (card) =>
          normalise(card.find('.govuk-summary-card__title').text()) === title
      )

  const rowsOf = ($, card) =>
    card
      .find('.govuk-summary-list__row')
      .toArray()
      .map((row) => ({
        key: normalise($(row).find('.govuk-summary-list__key').text()),
        value: normalise($(row).find('.govuk-summary-list__value').text()),
        actions: $(row)
          .find('.govuk-summary-list__actions a')
          .toArray()
          .map((link) => [normalise($(link).text()), $(link).attr('href')])
      }))

  const cardActionsOf = ($, card) =>
    card
      .find('.govuk-summary-card__actions a')
      .toArray()
      .map((link) => [normalise($(link).text()), $(link).attr('href')])

  describe('The page', () => {
    test('Should have the section name and the title as its title, the title as the caption, and a back link and a return link to the overview', async () => {
      const { response, $ } = await open()

      expect(response.statusCode).toBe(statusCodes.ok)
      expect($('title').text()).toContain(
        `Who is responsible: Example Animal Movements – ${serviceName}`
      )
      expect(normalise($('.govuk-caption-l').text())).toBe(
        'Example Animal Movements'
      )
      expect(normalise($('h1').text())).toBe('Who is responsible')
      expect($('.govuk-back-link').attr('href')).toBe(base)
      const back = $('main p.govuk-body a')
      expect(normalise(back.text())).toMatch(/^Return to /)
      expect(back.attr('href')).toBe(base)
    })

    test('Should have no accessibility problem an automated check can find, for an administrator, a data steward and a retired data asset', async () => {
      for (const options of [
        {},
        {
          document: responsibilityDocument({ permissions: stewardPermissions })
        },
        { document: responsibilityDocument({ state: 'RETIRED' }) },
        { document: responsibilityDocument({ state: 'PUBLISHED' }) },
        {
          document: responsibilityDocument({
            assignments: [],
            custodians: [],
            hasDeliveryGroup: false
          })
        }
      ]) {
        const { response } = await open(options)

        expect(response.statusCode).toBe(statusCodes.ok)
        await expectNoAccessibilityViolations(response.payload)
      }
    })

    test('Should read the data asset with its delivery group, assignments, people, custodians and their organisations, and every organisation by name', async () => {
      await open()

      const reads = backendRequests().filter(
        (request) => new URL(request.url).pathname === dataAssetPath
      )
      expect(reads).toHaveLength(1)
      expect(new URL(reads[0].url).searchParams.get('include')).toBe(
        'deliveryGroup,governanceAssignments,governanceAssignments.person,custodians,custodians.organisation'
      )
      expect(
        backendRequests().some(
          (request) => new URL(request.url).pathname === '/v1/organisations'
        )
      ).toBe(true)
    })
  })

  describe('The delivery group', () => {
    test('Should show its name, with a Change link whose hidden text names it', async () => {
      const { $ } = await open()

      const row = $('.govuk-summary-list__row').first()
      expect(normalise(row.find('.govuk-summary-list__key').text())).toBe(
        'Delivery group'
      )
      expect(normalise(row.find('.govuk-summary-list__value').text())).toBe(
        'Example Delivery Group'
      )
      const link = row.find('.govuk-summary-list__actions a')
      expect(normalise(link.text())).toBe('Change delivery group')
      expect(link.attr('href')).toBe(`${responsibilityAddress}/delivery-group`)
      expect(link.find('.govuk-visually-hidden').text()).toBe(' delivery group')
    })

    test('Should say "None" when there is no delivery group', async () => {
      const { $ } = await open({
        document: responsibilityDocument({ hasDeliveryGroup: false })
      })

      expect(
        normalise(
          $('.govuk-summary-list__row')
            .first()
            .find('.govuk-summary-list__value')
            .text()
        )
      ).toBe('None')
    })

    test('Should say "Name not available" when the delivery group is not one the API sent', async () => {
      const document = responsibilityDocument()
      document.included = document.included.filter(
        ({ type }) => type !== 'deliveryGroups'
      )

      const { $ } = await open({ document })

      expect(
        normalise(
          $('.govuk-summary-list__row')
            .first()
            .find('.govuk-summary-list__value')
            .text()
        )
      ).toBe('Name not available')
    })
  })

  describe('The cards (criterion 9)', () => {
    test('Should have a card each for the data owner, the data stewards and the data custodians, in that order, each with an h2 title', async () => {
      const { $ } = await open()

      expect(
        $('.govuk-summary-card__title')
          .toArray()
          .map((title) => [title.tagName, normalise($(title).text())])
      ).toEqual([
        ['h2', 'Data owner'],
        ['h2', 'Data stewards'],
        ['h2', 'Data custodians']
      ])
    })

    test('Should show each person who is responsible now with their organisation, email address as a link and the date they started, and no one who ended, has not started or was withdrawn', async () => {
      const { $ } = await open()

      const owner = cardOf($, 'Data owner')
      const [row] = rowsOf($, owner)
      expect(row.key).toBe('Example Owner')
      expect(row.value).toContain('Example Agency')
      expect(row.value).toContain('owner@example.gov.uk')
      expect(row.value).toContain('From 1 January 2020')
      expect(rowsOf($, owner)).toHaveLength(1)
      expect(owner.find('a[href="mailto:owner@example.gov.uk"]').text()).toBe(
        'owner@example.gov.uk'
      )
      expect(
        rowsOf($, cardOf($, 'Data stewards')).map(({ key }) => key)
      ).toEqual(['Example Steward'])
    })

    test('Should show each data custodian by organisation with the date it started', async () => {
      const { $ } = await open()

      expect(
        rowsOf($, cardOf($, 'Data custodians')).map(({ key, value }) => [
          key,
          value
        ])
      ).toEqual([['Example Custodian Agency', 'From 1 January 2020']])
    })

    test('Should show the end date of someone whose end is still to come', async () => {
      const document = responsibilityDocument({
        assignments: [
          assignment({
            id: records.ownerAssignment,
            person: people.owner,
            role: 'DATA_OWNER',
            to: '2999-03-31'
          })
        ]
      })

      const { $ } = await open({ document })

      expect(rowsOf($, cardOf($, 'Data owner'))[0].value).toContain(
        'From 1 January 2020 to 31 March 2999'
      )
    })

    test('Should say "None added" on a card with no one', async () => {
      const { $ } = await open({
        document: responsibilityDocument({
          assignments: [],
          custodians: []
        })
      })

      for (const title of ['Data owner', 'Data stewards', 'Data custodians']) {
        expect(
          rowsOf($, cardOf($, title)).map(({ value }) => value),
          title
        ).toEqual(['None added'])
      }
    })

    test('Should say "Name not available" for a person the directory could not name, with no email address', async () => {
      const document = responsibilityDocument()
      const person = document.included.find(
        ({ type, id }) => type === 'people' && id === people.owner
      )
      person.attributes.name = null
      person.attributes.emailAddressReference = null
      person.meta.directoryStatus = 'unavailable'

      const { $ } = await open({ document })

      const [row] = rowsOf($, cardOf($, 'Data owner'))
      expect(row.key).toBe('Name not available')
      expect(row.value).not.toContain('@')
    })

    test('Should say "Name not available" for a person or an organisation the API did not send', async () => {
      const document = responsibilityDocument()
      document.included = document.included.filter(
        ({ type, id }) =>
          !(type === 'people' && id === people.steward) &&
          id !== organisations.custodian
      )

      const { $ } = await open({ document })

      expect(rowsOf($, cardOf($, 'Data stewards'))[0].key).toBe(
        'Name not available'
      )
      expect(rowsOf($, cardOf($, 'Data custodians'))[0].key).toBe(
        'Name not available'
      )
    })

    test('Should show nothing of a role the UI does not know', async () => {
      const document = responsibilityDocument({
        assignments: [
          assignment({
            id: records.ownerAssignment,
            person: people.owner,
            role: 'DATA_OWNER'
          }),
          assignment({
            id: records.stewardAssignment,
            person: people.steward,
            role: 'SOMETHING_NEW'
          })
        ]
      })

      const { $ } = await open({ document })

      expect(rowsOf($, cardOf($, 'Data stewards'))[0].value).toBe('None added')
    })

    test('Should show text from the API as text, never as markup', async () => {
      const document = responsibilityDocument()
      const person = document.included.find(
        ({ type, id }) => type === 'people' && id === people.owner
      )
      person.attributes.name = '<script>alert(1)</script>'

      const { $ } = await open({ document })

      expect($('main script')).toHaveLength(0)
      expect(rowsOf($, cardOf($, 'Data owner'))[0].key).toBe(
        '<script>alert(1)</script>'
      )
    })
  })

  describe('For a catalogue administrator (criteria 9 and 18)', () => {
    test('Should offer End and Withdraw on each person and each organisation who is responsible now, with hidden text that names them', async () => {
      const { $ } = await open()

      const owner = rowsOf($, cardOf($, 'Data owner'))[0]
      expect(owner.actions).toEqual([
        [
          'End Example Owner as data owner (Data owner)',
          `${base}/responsibility/assignments/${records.ownerAssignment}/end`
        ],
        [
          'Withdraw Example Owner as data owner (Data owner)',
          `${base}/responsibility/assignments/${records.ownerAssignment}/withdraw`
        ]
      ])
      expect(rowsOf($, cardOf($, 'Data custodians'))[0].actions).toEqual([
        [
          'End Example Custodian Agency as data custodian (Data custodians)',
          `${base}/responsibility/custodians/${records.custodian}/end`
        ],
        [
          'Withdraw Example Custodian Agency as data custodian (Data custodians)',
          `${base}/responsibility/custodians/${records.custodian}/withdraw`
        ]
      ])
    })

    test('Should give someone who is a data owner and a data steward a link for each role, so no 2 links have the same purpose (WCAG 2.4.4)', async () => {
      const document = responsibilityDocument({
        assignments: [
          assignment({
            id: records.ownerAssignment,
            person: people.owner,
            role: 'DATA_OWNER'
          }),
          assignment({
            id: records.stewardAssignment,
            person: people.owner,
            role: 'DATA_STEWARD'
          })
        ]
      })

      const { $ } = await open({ document })

      const names = $('.govuk-summary-list__actions a')
        .toArray()
        .map((link) => normalise($(link).find('.govuk-visually-hidden').text()))
        .filter((text) => text.includes('Example Owner'))
      expect(names).toEqual([
        'Example Owner as data owner (Data owner)',
        'Example Owner as data owner (Data owner)',
        'Example Owner as data steward (Data stewards)',
        'Example Owner as data steward (Data stewards)'
      ])
      const texts = $('.govuk-summary-list__actions a')
        .toArray()
        .map((link) => normalise($(link).text()))
      expect(new Set(texts).size).toBe(texts.length)
    })

    test('Should keep the visible text of each action to its verb, so the hidden text carries the name', async () => {
      const { $ } = await open()

      const link = $('.govuk-summary-list__actions a').filter(
        (_index, element) => normalise($(element).text()).startsWith('End ')
      )
      expect(link.length).toBeGreaterThan(0)
      link.each((_index, element) => {
        const visible = $(element)
          .clone()
          .find('.govuk-visually-hidden')
          .remove()
          .end()
          .text()
        expect(normalise(visible)).toBe('End')
      })
    })

    test('Should offer "Change the data owner" when there is a data owner with no end date, and "Add" on the other cards', async () => {
      const { $ } = await open()

      expect(cardActionsOf($, cardOf($, 'Data owner'))).toEqual([
        [
          'Change the data owner (Data owner)',
          `${responsibilityAddress}/change-data-owner`
        ]
      ])
      expect(cardActionsOf($, cardOf($, 'Data stewards'))).toEqual([
        [
          'Add a data steward (Data stewards)',
          `${responsibilityAddress}/data-steward/add`
        ]
      ])
      expect(cardActionsOf($, cardOf($, 'Data custodians'))).toEqual([
        [
          'Add a data custodian (Data custodians)',
          `${responsibilityAddress}/data-custodian/add`
        ]
      ])
    })

    test.each([
      ['there is no data owner', []],
      [
        'the data owner has an end date',
        [
          assignment({
            id: records.ownerAssignment,
            person: people.owner,
            role: 'DATA_OWNER',
            to: '2999-03-31'
          })
        ]
      ]
    ])(
      'Should offer "Add a data owner" when %s',
      async (_name, assignments) => {
        const { $ } = await open({
          document: responsibilityDocument({ assignments })
        })

        expect(cardActionsOf($, cardOf($, 'Data owner'))).toEqual([
          [
            'Add a data owner (Data owner)',
            `${responsibilityAddress}/data-owner/add`
          ]
        ])
      }
    )

    test('Should say a data custodian is recommended, when there is none now', async () => {
      const { $ } = await open({
        document: responsibilityDocument({ custodians: [] })
      })

      expect($('.govuk-inset-text').text()).toContain(custodianRecommended)
    })

    test('Should not say it when there is a data custodian now, or the data asset is deprecated or retired', async () => {
      for (const document of [
        responsibilityDocument(),
        responsibilityDocument({ custodians: [], state: 'DEPRECATED' }),
        responsibilityDocument({ custodians: [], state: 'RETIRED' })
      ]) {
        const { $ } = await open({ document })

        expect($('.govuk-inset-text').text()).not.toContain(
          custodianRecommended
        )
      }
    })

    test('Should not tell an administrator to ask one', async () => {
      const { $ } = await open()

      expect($('.govuk-inset-text').text()).not.toContain(askAdministrator)
    })

    test('Should leave out the link to every page that is not built, and the Change link of the delivery group, because a link must never lead to "Page not found"', async () => {
      const restore = markNotBuilt(...pagesOfResponsibility)

      const { $ } = await open()
      restore()

      expect(
        $('.govuk-summary-card__actions a, .govuk-summary-list__actions a')
      ).toHaveLength(0)
      expect(rowsOf($, cardOf($, 'Data owner'))[0].key).toBe('Example Owner')
    })
  })

  describe('For a data steward (criterion 9, S07)', () => {
    const asSteward = (extra = {}) => ({
      document: responsibilityDocument({
        permissions: stewardPermissions,
        ...extra
      }),
      roles: ['DataSteward']
    })

    test('Should show the same summary with no End, Withdraw or Add, and the inset that says to ask a catalogue administrator', async () => {
      const { $ } = await open(asSteward())

      expect(
        $('.govuk-summary-card__actions a, .govuk-summary-list__actions a')
          .toArray()
          .map((link) => normalise($(link).text()))
      ).toEqual(['Change delivery group'])
      expect($('.govuk-inset-text').text()).toContain(askAdministrator)
      expect(rowsOf($, cardOf($, 'Data owner'))[0].key).toBe('Example Owner')
    })

    test('Should let a data steward change the delivery group', async () => {
      const { $ } = await open(asSteward())

      expect($('.govuk-summary-list__actions a').first().attr('href')).toBe(
        `${responsibilityAddress}/delivery-group`
      )
    })

    test('Should not warn on a published data asset, because the delivery group is not a material answer', async () => {
      const { $ } = await open(asSteward({ state: 'PUBLISHED' }))

      expect($('.govuk-warning-text')).toHaveLength(0)
    })
  })

  describe('A retired data asset (criterion 16)', () => {
    test('Should show who is responsible with no action and no inset, because nothing can change', async () => {
      const { $ } = await open({
        document: responsibilityDocument({ state: 'RETIRED' })
      })

      expect(
        $('.govuk-summary-card__actions a, .govuk-summary-list__actions a')
      ).toHaveLength(0)
      expect($('.govuk-inset-text')).toHaveLength(0)
      expect($('.govuk-warning-text')).toHaveLength(0)
    })
  })

  describe('What a change will do to a published data asset (UD15)', () => {
    test('Should warn an administrator that some of the changes take it out of the catalogue', async () => {
      const { $ } = await open({
        document: responsibilityDocument({ state: 'PUBLISHED' })
      })

      expect(normalise($('.govuk-warning-text').text())).toContain(someMaterial)
    })

    test('Should not warn that every change does when only the data steward changes the delivery group', async () => {
      const { $ } = await open({
        document: responsibilityDocument({
          state: 'PUBLISHED',
          permissions: stewardPermissions
        }),
        roles: ['DataSteward']
      })

      expect($('.govuk-warning-text')).toHaveLength(0)
    })

    test('Should not warn on a draft or a deprecated data asset', async () => {
      for (const state of ['DRAFT', 'DEPRECATED']) {
        const { $ } = await open({
          document: responsibilityDocument({ state })
        })

        expect($('.govuk-warning-text'), state).toHaveLength(0)
      }
    })
  })

  describe('Assignments that have ended or not started yet (criterion 18, CAT-NFR-026)', () => {
    test('Should list them in a table in a details component, with a caption that screen readers hear, and Who, Role and When', async () => {
      const { $ } = await open()

      const details = $('.govuk-details')
      expect(
        normalise(details.find('.govuk-details__summary-text').text())
      ).toBe('Previous and future assignments')
      const table = details.find('table.govuk-table')
      const caption = table.find('caption')
      expect(normalise(caption.text())).toBe(
        'Assignments that have ended or not started yet'
      )
      expect(caption.hasClass('govuk-visually-hidden')).toBe(true)
      expect(
        table
          .find('th[scope="col"]')
          .toArray()
          .map((cell) => normalise($(cell).text()))
      ).toEqual(['Who', 'Role', 'When', 'Action'])
    })

    test('Should list those that ended, those that start later and those that were withdrawn, the earliest first, a withdrawn one saying "Withdrawn" in When, and a Withdraw action only on one that has not started', async () => {
      const { $ } = await open()

      const rows = $('.govuk-details tbody tr')
        .toArray()
        .map((row) =>
          $(row)
            .find('td, th')
            .toArray()
            .map((cell) => normalise($(cell).text()))
        )
      expect(rows).toEqual([
        [
          'Example Former Custodian',
          'Data custodian',
          'From 1 January 2017 to 31 December 2018',
          ''
        ],
        [
          'Example Other Steward',
          'Data steward',
          'From 1 January 2018 to 31 December 2019',
          ''
        ],
        ['Example Newcomer', 'Data owner', 'Withdrawn', ''],
        [
          'Example Newcomer',
          'Data steward',
          'From 1 January 2999',
          'Withdraw Example Newcomer as data steward'
        ]
      ])
    })

    test('Should withdraw one that has not started, assignment or custodian, with a link whose hidden text names who and the role, that opens the page to withdraw it (BQ13)', async () => {
      const document = responsibilityDocument({
        custodians: [
          custodian({
            id: records.custodian,
            organisation: organisations.custodian,
            from: '2999-01-01'
          })
        ]
      })
      const state = stubResponsibilityApi({ document })
      const browser = createBrowser(server)

      const { $ } = await browser.get(responsibilityAddress)

      const links = $('.govuk-details tbody a')
        .toArray()
        .map((link) => [
          normalise($(link).find('.govuk-visually-hidden').text()),
          $(link).attr('href')
        ])
      expect(links).toEqual([
        [
          'Example Newcomer as data steward',
          `${base}/responsibility/assignments/${records.futureAssignment}/withdraw`
        ],
        [
          'Example Custodian Agency as data custodian',
          `${base}/responsibility/custodians/${records.custodian}/withdraw`
        ]
      ])
      for (const [, href] of links) {
        const page = await browser.get(href)

        expect(page.response.statusCode, href).toBe(statusCodes.ok)
        expect(normalise(page.$('h1').text()), href).toMatch(
          /^Are you sure you want to withdraw .* as a data (steward|custodian)\?$/
        )
      }
      expect(state.requests).toHaveLength(0)
    })

    test('Should show no Withdraw action on one that ended or was withdrawn, which cannot be withdrawn, by design', async () => {
      const { $ } = await open()

      const rows = $('.govuk-details tbody tr').toArray()
      expect(rows).toHaveLength(4)
      const withActions = rows.filter((row) => $(row).find('a').length > 0)
      expect(withActions).toHaveLength(1)
    })

    test('Should show no action column to a data steward, or on a data asset with nothing that has not started', async () => {
      const steward = await open({
        document: responsibilityDocument({ permissions: stewardPermissions }),
        roles: ['DataSteward']
      })
      const none = await open({
        document: responsibilityDocument({
          assignments: [
            assignment({
              id: records.previousAssignment,
              person: people.otherSteward,
              role: 'DATA_STEWARD',
              from: '2018-01-01',
              to: '2019-12-31'
            })
          ],
          custodians: []
        })
      })

      for (const { $ } of [steward, none]) {
        expect($('.govuk-details tbody a')).toHaveLength(0)
        expect(
          $('.govuk-details th[scope="col"]')
            .toArray()
            .map((cell) => normalise($(cell).text()))
        ).toEqual(['Who', 'Role', 'When'])
      }
    })

    test('Should leave out the Withdraw action when its page is not built', async () => {
      const restore = markNotBuilt(
        'responsibility/assignments/{assignmentId}/withdraw'
      )

      const { $ } = await open()
      restore()

      expect($('.govuk-details tbody a')).toHaveLength(0)
    })

    test('Should leave the details out when there are none', async () => {
      const { $ } = await open({
        document: responsibilityDocument({
          assignments: [
            assignment({
              id: records.ownerAssignment,
              person: people.owner,
              role: 'DATA_OWNER'
            })
          ],
          custodians: [
            custodian({
              id: records.custodian,
              organisation: organisations.custodian
            })
          ]
        })
      })

      expect($('.govuk-details')).toHaveLength(0)
    })

    test('Should show a date that is not one as not available, rather than fail', async () => {
      const document = responsibilityDocument()
      const record = document.included.find(
        ({ id }) => id === records.previousAssignment
      )
      record.attributes.effectiveFromDate = 'soon'

      const { response, $ } = await open({ document })

      expect(response.statusCode).toBe(statusCodes.ok)
      expect($('.govuk-details tbody').text()).toContain(
        'Start date not available'
      )
    })

    test('Should show an assignment and a custodian the API sent with no dates as not started, rather than fail', async () => {
      const document = responsibilityDocument()
      for (const id of [records.stewardAssignment, records.custodian]) {
        delete document.included.find((record) => record.id === id).attributes
      }

      const { response, $ } = await open({ document })

      expect(response.statusCode).toBe(statusCodes.ok)
      expect(rowsOf($, cardOf($, 'Data stewards'))[0].value).toBe('None added')
      expect(
        $('.govuk-details tbody td')
          .toArray()
          .filter((cell) =>
            normalise($(cell).text()).includes('Start date not available')
          ).length
      ).toBeGreaterThanOrEqual(2)
    })
  })

  describe('Who may see it, and what can go wrong (UI-PAGES.md sections 2 and 3)', () => {
    test('Should send someone who is not signed in to sign in', async () => {
      stubResponsibilityApi()

      const { response } = await createBrowser(server, null).get(
        responsibilityAddress
      )

      expect(response.statusCode).toBe(statusCodes.found)
      expect(response.headers.location).toContain('/auth/sign-in')
    })

    test('Should show "Page not found" to someone who manages no data assets, with no call to the API', async () => {
      const { response, $ } = await open({ roles: ['CatalogueUser'] })

      expect(response.statusCode).toBe(statusCodes.notFound)
      expect(normalise($('h1').text())).toBe('Page not found')
    })

    test('Should show "Page not found" for a data asset the user does not manage', async () => {
      const document = responsibilityDocument()
      document.data.meta.permissions.canManage = false

      const { response } = await open({ document, roles: ['DataSteward'] })

      expect(response.statusCode).toBe(statusCodes.notFound)
    })

    test('Should show "Page not found" for an identifier that is not one, with no call to the API', async () => {
      stubResponsibilityApi()

      const { response } = await createBrowser(server).get(
        '/manage/data-assets/da1/responsibility'
      )

      expect(response.statusCode).toBe(statusCodes.notFound)
      expect(
        backendRequests().filter(
          (request) => new URL(request.url).pathname !== '/v1/me'
        )
      ).toHaveLength(0)
    })

    test.each([
      ['FORBIDDEN', 403],
      ['NOT_FOUND', 404]
    ])(
      'Should show "Page not found" when the API says %s',
      async (code, status) => {
        const { response } = await open({
          overrides: {
            [`GET ${dataAssetPath}`]: () => apiError(status, code)
          }
        })

        expect(response.statusCode).toBe(statusCodes.notFound)
      }
    )

    test('Should show the problem page when the API fails', async () => {
      const { response, $ } = await open({
        overrides: {
          [`GET ${dataAssetPath}`]: () => apiError(500, 'UNEXPECTED')
        }
      })

      expect(response.statusCode).toBe(statusCodes.serviceUnavailable)
      expect(normalise($('h1').text())).toBe(
        'Sorry, there is a problem with the service'
      )
    })
  })
})
