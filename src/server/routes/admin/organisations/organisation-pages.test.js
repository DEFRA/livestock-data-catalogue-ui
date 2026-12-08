import { statusCodes } from '#/server/common/constants/status-codes.js'
import { clearReferenceDataCache } from '#/server/common/helpers/catalogue-api/reference-data.js'
import { createServer } from '#/server/server.js'
import { administratorHandlers, normalise } from '#/test-helpers/admin.js'
import { expectNoAccessibilityViolations } from '#/test-helpers/axe.js'
import { createBrowser } from '#/test-helpers/browser.js'
import { backendRequests, stubBackend } from '#/test-helpers/catalogue-api.js'
import { apiError, queryOf } from '#/test-helpers/catalogue-stubs.js'
import {
  ids,
  listAnswer,
  organisationResource,
  resourceAnswer
} from '#/test-helpers/records.js'

const listAddress = '/admin/organisations'
const problemTitle = 'Sorry, there is a problem with the service'
const pageSize = 10

function organisationsOnPage(page, total) {
  const first = (page - 1) * pageSize
  return Array.from({ length: Math.min(pageSize, total - first) }, (_, index) =>
    organisationResource({
      id: `00000000-0000-4000-8000-0000000004${String(first + index).padStart(2, '0')}`,
      name: `Example Organisation ${first + index + 1}`,
      abbreviatedName: `EO${first + index + 1}`,
      parent: null
    })
  )
}

/** The API's list: 10 to a page, and every name when 100 are asked for */
function pagedOrganisations(total) {
  return (request) => {
    const query = queryOf(request)
    const page = Number(query.get('page[number]') ?? 1)
    const size = Number(query.get('page[size]') ?? pageSize)
    const everyone = organisationsOnPage(1, total)
    if (size > pageSize) {
      const all = Array.from({ length: total }, (_, index) =>
        organisationResource({
          id: `00000000-0000-4000-8000-0000000004${String(index).padStart(2, '0')}`,
          name: `Example Organisation ${index + 1}`,
          parent: null
        })
      )
      return listAnswer(all, { total })
    }
    return listAnswer(everyone.length ? organisationsOnPage(page, total) : [], {
      page,
      total,
      totalPages: Math.ceil(total / pageSize)
    })
  }
}

describe('Organisations (S01, S02)', () => {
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
        'GET /v1/organisations': pagedOrganisations(23)
      })
    )
  })

  function callsTo(path) {
    return backendRequests().filter(
      (request) => new URL(request.url).pathname === path
    )
  }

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

  describe('The list of organisations', () => {
    test('Should show every organisation of the page by name, 10 to a page, with its type and parent', async () => {
      stubBackend(
        administratorHandlers({
          'GET /v1/organisations': () =>
            listAnswer(
              [
                organisationResource({
                  id: ids.agency,
                  name: 'Example Agency',
                  abbreviatedName: 'EA',
                  parent: ids.department
                }),
                organisationResource({
                  id: ids.department,
                  name: 'Example Department',
                  abbreviatedName: null,
                  typeCode: 'GOVERNMENT_DEPARTMENT',
                  parent: null
                })
              ],
              { total: 2 }
            )
        })
      )
      const { response, $ } = await createBrowser(server).get(listAddress)

      expect(response.statusCode).toBe(statusCodes.ok)
      expect(normalise($('h1').text())).toBe('Organisations')
      expect($('title').text()).toContain('Organisations – Livestock Data')
      expect($('table')).toHaveLength(0)
      expect(cardsOf($)).toEqual([
        {
          title: 'Example Agency',
          rows: {
            'Abbreviated name': 'EA',
            Type: 'Executive Agency',
            'Parent organisation': 'Example Department'
          }
        },
        {
          title: 'Example Department',
          rows: {
            Type: 'Government Department',
            'Parent organisation': 'None'
          }
        }
      ])
      expect($('.govuk-summary-card__title a').first().attr('href')).toBe(
        `${listAddress}/${ids.agency}`
      )
      expect($('a.govuk-button').text().trim()).toBe('Add an organisation')
      expect($('a.govuk-button').attr('href')).toBe(`${listAddress}/add`)
      expect($('.govuk-pagination')).toHaveLength(0)
    })

    test('Should put the page of the list in the title and the pagination, from page 1', async () => {
      const { $ } = await createBrowser(server).get(listAddress)

      expect($('title').text()).toContain(
        'Organisations (page 1 of 3) – Livestock Data Catalogue'
      )
      expect($('.govuk-summary-card')).toHaveLength(10)
      expect(
        $('.govuk-pagination__link[href="/admin/organisations?page=2"]').length
      ).toBeGreaterThan(0)
      expect(
        $('.govuk-pagination__link[href="/admin/organisations"]').length
      ).toBeGreaterThan(0)
    })

    test('Should ask the API for the page the address names, 10 to a page', async () => {
      const { $ } = await createBrowser(server).get(`${listAddress}?page=3`)

      expect($('title').text()).toContain('(page 3 of 3)')
      expect($('.govuk-summary-card')).toHaveLength(3)
      const listCalls = callsTo('/v1/organisations').filter(
        (request) => queryOf(request).get('page[number]') === '3'
      )
      expect(listCalls).toHaveLength(1)
      expect(queryOf(listCalls[0]).has('page[size]')).toBe(false)
    })

    test.each(['0', '-1', '1.5', 'abc', '01', '1234567', ' 2'])(
      'Should send page "%s" back to the first page',
      async (page) => {
        const { response } = await createBrowser(server).get(
          `${listAddress}?page=${encodeURIComponent(page)}`
        )

        expect(response.statusCode).toBe(statusCodes.seeOther)
        expect(response.headers.location).toBe(listAddress)
      }
    )

    test('Should send a page past the last back to the first page', async () => {
      const { response } = await createBrowser(server).get(
        `${listAddress}?page=4`
      )

      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(response.headers.location).toBe(listAddress)
    })

    test('Should send a page given more than once back to the first page', async () => {
      const { response } = await createBrowser(server).get(
        `${listAddress}?page=2&page=3`
      )

      expect(response.statusCode).toBe(statusCodes.seeOther)
    })

    test('Should say so when there are no organisations yet', async () => {
      stubBackend(
        administratorHandlers({
          'GET /v1/organisations': () =>
            listAnswer([], { total: 0, totalPages: 0 })
        })
      )
      const { $ } = await createBrowser(server).get(listAddress)

      expect($('title').text()).toContain('Organisations – Livestock Data')
      expect($('main').text()).toContain(
        'No organisations have been added yet.'
      )
      expect($('.govuk-summary-card')).toHaveLength(0)
    })

    test('Should write what the API sends as text, never as markup', async () => {
      stubBackend(
        administratorHandlers({
          'GET /v1/organisations': () =>
            listAnswer([
              organisationResource({
                name: '<script>alert(1)</script> Agency',
                abbreviatedName: '<b>EA</b>'
              })
            ])
        })
      )
      const { response, $ } = await createBrowser(server).get(listAddress)

      expect(response.payload).not.toContain('<script>alert(1)')
      expect(response.payload).not.toContain('<b>EA</b>')
      expect($('.govuk-summary-card__title a').text()).toBe(
        '<script>alert(1)</script> Agency'
      )
    })

    test('Should show the problem page when the API fails', async () => {
      stubBackend(
        administratorHandlers({
          'GET /v1/organisations': () => apiError(500, 'UNEXPECTED')
        })
      )
      const { response, $ } = await createBrowser(server).get(listAddress)

      expect(response.statusCode).toBe(statusCodes.serviceUnavailable)
      expect(normalise($('h1').text())).toBe(problemTitle)
    })

    test('Should show "Page not found" when the API refuses the user', async () => {
      stubBackend(
        administratorHandlers({
          'GET /v1/organisations': () => apiError(403, 'FORBIDDEN')
        })
      )
      const { response, $ } = await createBrowser(server).get(listAddress)

      expect(response.statusCode).toBe(statusCodes.notFound)
      expect(normalise($('h1').text())).toBe('Page not found')
    })

    test('Should have no accessibility problems', async () => {
      const { response } = await createBrowser(server).get(listAddress)

      await expectNoAccessibilityViolations(response.payload)
    })

    test('Should have no accessibility problems with no organisations', async () => {
      stubBackend(
        administratorHandlers({
          'GET /v1/organisations': () =>
            listAnswer([], { total: 0, totalPages: 0 })
        })
      )
      const { response } = await createBrowser(server).get(listAddress)

      await expectNoAccessibilityViolations(response.payload)
    })
  })

  describe('One organisation', () => {
    const address = `${listAddress}/${ids.agency}`

    function stubOrganisation(resource, revision = 3) {
      stubBackend(
        administratorHandlers({
          'GET /v1/organisations': () =>
            listAnswer(
              [
                organisationResource({
                  id: ids.department,
                  name: 'Example Department',
                  parent: null
                }),
                organisationResource({ id: ids.agency })
              ],
              { total: 2 }
            ),
          [`GET /v1/organisations/${ids.agency}`]: () =>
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

    test('Should show every answer, with a Change link that names it', async () => {
      stubOrganisation(
        organisationResource({
          description: 'A made-up agency',
          website: 'https://www.example.gov.uk/agency'
        })
      )
      const { response, $ } = await createBrowser(server).get(address)
      const rows = rowsOf($)

      expect(response.statusCode).toBe(statusCodes.ok)
      expect(normalise($('h1').text())).toBe('Example Agency')
      expect($('title').text()).toContain(
        'Example Agency – Livestock Data Catalogue'
      )
      expect(Object.keys(rows)).toEqual([
        'Name',
        'Abbreviated name',
        'Type',
        'Parent organisation',
        'Website',
        'Description'
      ])
      expect(rows.Name.value).toBe('Example Agency')
      expect(rows.Type.value).toBe('Executive Agency')
      expect(rows['Parent organisation'].value).toBe('Example Department')
      expect(rows.Description.value).toBe('A made-up agency')
      expect(rows.Name.action.attr('href')).toBe(`${address}/name`)
      expect(rows['Abbreviated name'].action.attr('href')).toBe(
        `${address}/abbreviated-name`
      )
      expect(rows.Type.action.attr('href')).toBe(`${address}/type`)
      expect(rows['Parent organisation'].action.attr('href')).toBe(
        `${address}/parent`
      )
      expect(rows.Website.action.attr('href')).toBe(`${address}/website`)
      expect(rows.Description.action.attr('href')).toBe(
        `${address}/description`
      )
      expect(normalise(rows.Name.action.text())).toBe('Change name')
      expect(normalise(rows['Parent organisation'].action.text())).toBe(
        'Change parent organisation'
      )
    })

    test('Should show an https website as a link', async () => {
      stubOrganisation(
        organisationResource({ website: 'https://www.example.gov.uk/agency' })
      )
      const { $ } = await createBrowser(server).get(address)

      const link = $('.govuk-summary-list__value a')
      expect(link.attr('href')).toBe('https://www.example.gov.uk/agency')
      expect(link.text()).toBe('https://www.example.gov.uk/agency')
    })

    test('Should show an http website as text, with no link', async () => {
      stubOrganisation(
        organisationResource({ website: 'http://www.example.gov.uk/agency' })
      )
      const { $ } = await createBrowser(server).get(address)

      expect($('.govuk-summary-list__value a')).toHaveLength(0)
      expect(rowsOf($).Website.value).toBe('http://www.example.gov.uk/agency')
    })

    test('Should show an organisation with no parent, abbreviated name, website or description', async () => {
      stubOrganisation(
        organisationResource({ abbreviatedName: null, parent: null })
      )
      const { $ } = await createBrowser(server).get(address)
      const rows = rowsOf($)

      expect(rows['Parent organisation'].value).toBe('None')
      expect(rows['Abbreviated name'].value).toBe('Not given')
      expect(rows.Website.value).toBe('Not given')
      expect(rows.Description.value).toBe('Not given')
    })

    test('Should say a name is not available rather than show a code or an ID', async () => {
      stubOrganisation(
        organisationResource({
          parent: '00000000-0000-4000-8000-000000000999',
          typeCode: 'UNLISTED_TYPE'
        })
      )
      const { response, $ } = await createBrowser(server).get(address)
      const rows = rowsOf($)

      expect(rows.Type.value).toBe('Name not available')
      expect(rows['Parent organisation'].value).toBe('Name not available')
      expect(response.payload).not.toContain('UNLISTED_TYPE')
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

    test('Should show "Page not found" when the API says there is no such organisation', async () => {
      stubBackend(
        administratorHandlers({
          [`GET /v1/organisations/${ids.agency}`]: () =>
            apiError(404, 'NOT_FOUND')
        })
      )
      const { response, $ } = await createBrowser(server).get(address)

      expect(response.statusCode).toBe(statusCodes.notFound)
      expect(normalise($('h1').text())).toBe('Page not found')
    })

    test('Should show the problem page for an answer the UI cannot read', async () => {
      stubOrganisation({
        type: 'organisations',
        id: ids.agency,
        attributes: {}
      })
      const { response } = await createBrowser(server).get(address)

      expect(response.statusCode).toBe(statusCodes.badGateway)
    })

    test('Should have no accessibility problems', async () => {
      stubOrganisation(
        organisationResource({
          description: 'A made-up agency',
          website: 'https://www.example.gov.uk/agency'
        })
      )
      const { response } = await createBrowser(server).get(address)

      await expectNoAccessibilityViolations(response.payload)
    })
  })
})
