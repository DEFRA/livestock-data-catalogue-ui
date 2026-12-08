import { statusCodes } from '#/server/common/constants/status-codes.js'
import { clearReferenceDataCache } from '#/server/common/helpers/catalogue-api/reference-data.js'
import { createServer } from '#/server/server.js'
import { administratorHandlers, normalise } from '#/test-helpers/admin.js'
import { expectNoAccessibilityViolations } from '#/test-helpers/axe.js'
import { createBrowser } from '#/test-helpers/browser.js'
import { backendRequests, stubBackend } from '#/test-helpers/catalogue-api.js'
import { apiError, queryOf } from '#/test-helpers/catalogue-stubs.js'
import {
  deliveryGroupResource,
  deliveryGroupsPath,
  ids,
  listAnswer,
  organisationResource,
  resourceAnswer
} from '#/test-helpers/records.js'

const listAddress = '/admin/delivery-groups'
const problemTitle = 'Sorry, there is a problem with the service'
const pageSize = 10

function groupsOnPage(page, total) {
  const first = (page - 1) * pageSize
  return Array.from({ length: Math.min(pageSize, total - first) }, (_, index) =>
    deliveryGroupResource({
      id: `00000000-0000-4000-8000-0000000006${String(first + index).padStart(2, '0')}`,
      name: `Example Delivery Group ${first + index + 1}`,
      description: `Made-up description ${first + index + 1}`
    })
  )
}

/** The API's list of delivery groups: 10 to a page */
function pagedDeliveryGroups(total) {
  return (request) => {
    const page = Number(queryOf(request).get('page[number]') ?? 1)
    return listAnswer(page > 0 ? groupsOnPage(page, total) : [], {
      path: deliveryGroupsPath,
      page,
      total,
      totalPages: Math.ceil(total / pageSize)
    })
  }
}

describe('Delivery groups (S04)', () => {
  let server

  beforeAll(async () => {
    server = await createServer()
    await server.initialize()
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  beforeEach(() => {
    clearReferenceDataCache()
    stubBackend(
      administratorHandlers({
        'GET /v1/organisations': () =>
          listAnswer([organisationResource({ id: ids.agency })]),
        'GET /v1/delivery-groups': pagedDeliveryGroups(23)
      })
    )
  })

  /** Each card of the list: its title, and its rows by key */
  function cardsOf($) {
    return $('.govuk-summary-card')
      .toArray()
      .map((card) => ({
        title: normalise($(card).find('.govuk-summary-card__title').text()),
        rows: Object.fromEntries(
          $(card)
            .find('.govuk-summary-list__row')
            .toArray()
            .map((row) => [
              normalise($(row).find('.govuk-summary-list__key').text()),
              normalise($(row).find('.govuk-summary-list__value').text())
            ])
        )
      }))
  }

  describe('The list of delivery groups', () => {
    test('Should show every delivery group of the page by name, with its organisation and description, and link each name to its delivery group', async () => {
      stubBackend(
        administratorHandlers({
          'GET /v1/organisations': () =>
            listAnswer([
              organisationResource({ id: ids.agency, name: 'Example Agency' }),
              organisationResource({
                id: ids.department,
                name: 'Example Department',
                parent: null
              })
            ]),
          'GET /v1/delivery-groups': () =>
            listAnswer(
              [
                deliveryGroupResource({
                  id: ids.deliveryGroup,
                  name: 'Example Delivery Group',
                  description: 'A made-up delivery group',
                  organisation: ids.agency
                }),
                deliveryGroupResource({
                  id: ids.otherDeliveryGroup,
                  name: 'Another Delivery Group',
                  organisation: ids.department
                })
              ],
              { path: deliveryGroupsPath, total: 2 }
            )
        })
      )
      const { response, $ } = await createBrowser(server).get(listAddress)

      expect(response.statusCode).toBe(statusCodes.ok)
      expect(normalise($('h1').text())).toBe('Delivery groups')
      expect($('title').text()).toContain(
        'Delivery groups – Livestock Data Catalogue'
      )
      expect($('table')).toHaveLength(0)
      expect(cardsOf($)).toEqual([
        {
          title: 'Example Delivery Group',
          rows: {
            Organisation: 'Example Agency',
            Description: 'A made-up delivery group'
          }
        },
        {
          title: 'Another Delivery Group',
          rows: { Organisation: 'Example Department' }
        }
      ])
      expect($('.govuk-summary-card__title a').first().attr('href')).toBe(
        `${listAddress}/${ids.deliveryGroup}`
      )
      expect($('.govuk-summary-card__title a').last().attr('href')).toBe(
        `${listAddress}/${ids.otherDeliveryGroup}`
      )
      expect($('a.govuk-button').text().trim()).toBe('Add a delivery group')
      expect($('a.govuk-button').attr('href')).toBe(`${listAddress}/add`)
      expect($('.govuk-pagination')).toHaveLength(0)
    })

    test('Should say an organisation name is not available rather than show its ID', async () => {
      stubBackend(
        administratorHandlers({
          'GET /v1/organisations': () => listAnswer([]),
          'GET /v1/delivery-groups': () =>
            listAnswer([deliveryGroupResource()], { path: deliveryGroupsPath })
        })
      )
      const { response, $ } = await createBrowser(server).get(listAddress)

      expect(cardsOf($)[0].rows.Organisation).toBe('Name not available')
      expect(response.payload).not.toContain(ids.agency)
    })

    test('Should put the page of the list in the title and the pagination, from page 1, at 10 to a page', async () => {
      const { $ } = await createBrowser(server).get(listAddress)

      expect($('title').text()).toContain(
        'Delivery groups (page 1 of 3) – Livestock Data Catalogue'
      )
      expect($('.govuk-summary-card')).toHaveLength(10)
      expect(
        $('.govuk-pagination__link[href="/admin/delivery-groups?page=2"]')
          .length
      ).toBeGreaterThan(0)
    })

    test('Should ask the API for the page the address names', async () => {
      const { $ } = await createBrowser(server).get(`${listAddress}?page=3`)

      expect($('title').text()).toContain('(page 3 of 3)')
      expect($('.govuk-summary-card')).toHaveLength(3)
      const listCalls = backendRequests().filter(
        (request) =>
          new URL(request.url).pathname === deliveryGroupsPath &&
          queryOf(request).get('page[number]') === '3'
      )
      expect(listCalls).toHaveLength(1)
    })

    test.each(['0', '-1', '1.5', 'abc', '01', '1234567', ' 2', '4'])(
      'Should send page "%s" back to the first page',
      async (page) => {
        const { response } = await createBrowser(server).get(
          `${listAddress}?page=${encodeURIComponent(page)}`
        )

        expect(response.statusCode).toBe(statusCodes.seeOther)
        expect(response.headers.location).toBe(listAddress)
      }
    )

    test('Should say so when there are no delivery groups yet', async () => {
      stubBackend(
        administratorHandlers({
          'GET /v1/delivery-groups': () =>
            listAnswer([], {
              path: deliveryGroupsPath,
              total: 0,
              totalPages: 0
            })
        })
      )
      const { $ } = await createBrowser(server).get(listAddress)

      expect($('main').text()).toContain(
        'No delivery groups have been added yet.'
      )
      expect($('.govuk-summary-card')).toHaveLength(0)
    })

    test('Should write what the API sends as text, never as markup', async () => {
      stubBackend(
        administratorHandlers({
          'GET /v1/delivery-groups': () =>
            listAnswer(
              [
                deliveryGroupResource({
                  name: '<script>alert(1)</script> Group',
                  description: '<b>bold</b>'
                })
              ],
              { path: deliveryGroupsPath }
            )
        })
      )
      const { response, $ } = await createBrowser(server).get(listAddress)

      expect(response.payload).not.toContain('<script>alert(1)')
      expect(response.payload).not.toContain('<b>bold</b>')
      expect($('.govuk-summary-card__title a').text()).toBe(
        '<script>alert(1)</script> Group'
      )
    })

    test.each([
      ['the API fails', () => apiError(500, 'UNEXPECTED'), 503, problemTitle],
      [
        'the API refuses the user',
        () => apiError(403, 'FORBIDDEN'),
        404,
        'Page not found'
      ]
    ])(
      'Should show the right page when %s',
      async (_name, answer, status, title) => {
        stubBackend(
          administratorHandlers({ 'GET /v1/delivery-groups': answer })
        )
        const { response, $ } = await createBrowser(server).get(listAddress)

        expect(response.statusCode).toBe(status)
        expect(normalise($('h1').text())).toBe(title)
      }
    )

    test('Should have no accessibility problems', async () => {
      const { response } = await createBrowser(server).get(listAddress)

      await expectNoAccessibilityViolations(response.payload)
    })

    test('Should have no accessibility problems with no delivery groups', async () => {
      stubBackend(
        administratorHandlers({
          'GET /v1/delivery-groups': () =>
            listAnswer([], {
              path: deliveryGroupsPath,
              total: 0,
              totalPages: 0
            })
        })
      )
      const { response } = await createBrowser(server).get(listAddress)

      await expectNoAccessibilityViolations(response.payload)
    })
  })

  describe('One delivery group', () => {
    const address = `${listAddress}/${ids.deliveryGroup}`

    function stubDeliveryGroup(resource, revision = 3) {
      stubBackend(
        administratorHandlers({
          'GET /v1/organisations': () =>
            listAnswer([
              organisationResource({ id: ids.agency, name: 'Example Agency' })
            ]),
          [`GET ${deliveryGroupsPath}/${ids.deliveryGroup}`]: () =>
            resourceAnswer(resource, revision)
        })
      )
    }

    function rowsOf($) {
      return Object.fromEntries(
        $('.govuk-summary-list__row')
          .toArray()
          .map((row) => [
            normalise($(row).find('.govuk-summary-list__key').text()),
            {
              value: normalise(
                $(row).find('.govuk-summary-list__value').text()
              ),
              action: $(row).find('.govuk-summary-list__actions a')
            }
          ])
      )
    }

    test('Should show every answer, with a Change link that names it for the name and the description only', async () => {
      stubDeliveryGroup(
        deliveryGroupResource({ description: 'A made-up delivery group' })
      )
      const { response, $ } = await createBrowser(server).get(address)
      const rows = rowsOf($)

      expect(response.statusCode).toBe(statusCodes.ok)
      expect(normalise($('h1').text())).toBe('Example Delivery Group')
      expect($('title').text()).toContain(
        'Example Delivery Group – Livestock Data Catalogue'
      )
      expect(Object.keys(rows)).toEqual(['Name', 'Organisation', 'Description'])
      expect(rows.Name.value).toBe('Example Delivery Group')
      expect(rows.Organisation.value).toBe('Example Agency')
      expect(rows.Description.value).toBe('A made-up delivery group')
      expect(rows.Name.action.attr('href')).toBe(`${address}/name`)
      expect(normalise(rows.Name.action.text())).toBe('Change name')
      expect(rows.Description.action.attr('href')).toBe(
        `${address}/description`
      )
      expect(normalise(rows.Description.action.text())).toBe(
        'Change description'
      )
      expect(rows.Organisation.action).toHaveLength(0)
      expect($('.govuk-back-link').attr('href')).toBe(listAddress)
    })

    test('Should show a delivery group with no description', async () => {
      stubDeliveryGroup(deliveryGroupResource())
      const { $ } = await createBrowser(server).get(address)

      expect(rowsOf($).Description.value).toBe('Not given')
    })

    test('Should say a name is not available rather than show an organisation ID', async () => {
      stubDeliveryGroup(
        deliveryGroupResource({
          organisation: '00000000-0000-4000-8000-000000000999'
        })
      )
      const { response, $ } = await createBrowser(server).get(address)

      expect(rowsOf($).Organisation.value).toBe('Name not available')
      expect(response.payload).not.toContain('000000000999')
    })

    test('Should show "Page not found" for an ID that is not a UUID, without calling the API', async () => {
      const { response, $ } = await createBrowser(server).get(
        `${listAddress}/not-a-uuid`
      )

      expect(response.statusCode).toBe(statusCodes.notFound)
      expect(normalise($('h1').text())).toBe('Page not found')
      expect(
        backendRequests().filter((request) =>
          new URL(request.url).pathname.includes('not-a-uuid')
        )
      ).toHaveLength(0)
    })

    test('Should show "Page not found" when the API says there is no such delivery group', async () => {
      stubBackend(
        administratorHandlers({
          [`GET ${deliveryGroupsPath}/${ids.deliveryGroup}`]: () =>
            apiError(404, 'NOT_FOUND')
        })
      )
      const { response, $ } = await createBrowser(server).get(address)

      expect(response.statusCode).toBe(statusCodes.notFound)
      expect(normalise($('h1').text())).toBe('Page not found')
    })

    test('Should show the problem page for an answer the UI cannot read', async () => {
      stubDeliveryGroup({
        type: 'deliveryGroups',
        id: ids.deliveryGroup,
        attributes: {}
      })
      const { response } = await createBrowser(server).get(address)

      expect(response.statusCode).toBe(statusCodes.badGateway)
    })

    test('Should have no accessibility problems', async () => {
      stubDeliveryGroup(
        deliveryGroupResource({ description: 'A made-up delivery group' })
      )
      const { response } = await createBrowser(server).get(address)

      await expectNoAccessibilityViolations(response.payload)
    })
  })
})
