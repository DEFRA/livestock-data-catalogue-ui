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
  personResource
} from '#/test-helpers/records.js'

const listAddress = '/admin/people'
const peoplePath = '/v1/people'
const problemTitle = 'Sorry, there is a problem with the service'

function peoplePage(people, options = {}) {
  return listAnswer(people, {
    path: peoplePath,
    extra: {
      included: [
        organisationResource({ id: ids.agency, name: 'Example Agency' }),
        organisationResource({
          id: ids.department,
          name: 'Example Department',
          parent: null
        })
      ]
    },
    ...options
  })
}

describe('People (S03)', () => {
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
  })

  function stubPeople(answer) {
    stubBackend(administratorHandlers({ [`GET ${peoplePath}`]: answer }))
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

  describe('The list of registered people', () => {
    test('Should show each person with their name, email address and organisation', async () => {
      stubPeople(() =>
        peoplePage([
          personResource(),
          personResource({
            id: ids.otherPerson,
            name: 'Another Person',
            email: 'another.person@example.gov.uk',
            organisation: ids.department
          })
        ])
      )

      const { response, $ } = await createBrowser(server).get(listAddress)

      expect(response.statusCode).toBe(statusCodes.ok)
      expect($('title').text()).toContain('People – Livestock Data Catalogue')
      expect(normalise($('h1').text())).toBe('People')
      expect($('table')).toHaveLength(0)
      expect(cardsOf($)).toEqual([
        {
          title: 'Example Person',
          rows: {
            'Email address': 'example.person@example.gov.uk',
            Organisation: 'Example Agency'
          }
        },
        {
          title: 'Another Person',
          rows: {
            'Email address': 'another.person@example.gov.uk',
            Organisation: 'Example Department'
          }
        }
      ])
      expect($('.govuk-summary-list__value a').first().attr('href')).toBe(
        'mailto:example.person@example.gov.uk'
      )
      expect($('a.govuk-button').text().trim()).toBe('Register a person')
      expect($('a.govuk-button').attr('href')).toBe('/admin/people/find')
    })

    test('Should say a name is not available for a person the directory found but gave no name', async () => {
      const person = personResource()
      person.attributes.name = null
      stubPeople(() => peoplePage([person]))

      const { $ } = await createBrowser(server).get(listAddress)

      expect(cardsOf($)[0].title).toBe('Name not available')
    })

    test('Should say where the directory could not give a name', async () => {
      stubPeople(() =>
        peoplePage([
          personResource({ status: 'unavailable' }),
          personResource({ id: ids.otherPerson, status: 'notFound' })
        ])
      )

      const { $ } = await createBrowser(server).get(listAddress)

      expect(cardsOf($)).toEqual([
        {
          title: 'Name not available',
          rows: { Organisation: 'Example Agency' }
        },
        {
          title: 'No longer in Microsoft Entra ID',
          rows: { Organisation: 'Example Agency' }
        }
      ])
      expect($('.govuk-summary-list__value a')).toHaveLength(0)
    })

    test('Should say a name is not available for an organisation it was not sent', async () => {
      stubPeople(() =>
        peoplePage([personResource({ organisation: ids.inspectorate })])
      )

      const { $ } = await createBrowser(server).get(listAddress)

      expect(cardsOf($)[0].rows.Organisation).toBe('Name not available')
    })

    test('Should ask the API for the page, with the organisations, 10 to a page, and no name in the address', async () => {
      stubPeople((request) =>
        peoplePage([personResource()], {
          page: Number(queryOf(request).get('page[number]')),
          totalPages: 3,
          total: 25
        })
      )

      const { $ } = await createBrowser(server).get(`${listAddress}?page=2`)

      expect($('title').text()).toContain('People (page 2 of 3) – Livestock')
      const call = backendRequests().find(
        (request) => new URL(request.url).pathname === peoplePath
      )
      expect(queryOf(call).get('page[number]')).toBe('2')
      expect(queryOf(call).get('include')).toBe('organisation')
      expect(queryOf(call).has('page[size]')).toBe(false)
      expect(call.url).not.toContain('Example')
      expect($('.govuk-pagination__link').length).toBeGreaterThan(0)
    })

    test.each(['0', 'abc', '01', '1.5'])(
      'Should send page "%s" back to the first page',
      async (page) => {
        stubPeople(() => peoplePage([personResource()]))

        const { response } = await createBrowser(server).get(
          `${listAddress}?page=${page}`
        )

        expect(response.statusCode).toBe(statusCodes.seeOther)
        expect(response.headers.location).toBe(listAddress)
      }
    )

    test('Should send a page past the last back to the first page', async () => {
      stubPeople(() => peoplePage([personResource()], { totalPages: 1 }))

      const { response } = await createBrowser(server).get(
        `${listAddress}?page=2`
      )

      expect(response.statusCode).toBe(statusCodes.seeOther)
    })

    test('Should say so when nobody has been registered', async () => {
      stubPeople(() => peoplePage([], { total: 0, totalPages: 0 }))

      const { $ } = await createBrowser(server).get(listAddress)

      expect($('title').text()).toContain('People – Livestock')
      expect($('main').text()).toContain('Nobody has been registered yet.')
      expect($('table')).toHaveLength(0)
    })

    test('Should write names as text, never as markup', async () => {
      stubPeople(() =>
        peoplePage([personResource({ name: '<script>alert(1)</script>' })])
      )

      const { response, $ } = await createBrowser(server).get(listAddress)

      expect(response.payload).not.toContain('<script>alert(1)')
      expect(cardsOf($)[0].title).toBe('<script>alert(1)</script>')
    })

    test('Should encode an email address in the link', async () => {
      stubPeople(() =>
        peoplePage([personResource({ email: 'a+b?c=d@example.gov.uk' })])
      )

      const { $ } = await createBrowser(server).get(listAddress)

      expect($('.govuk-summary-list__value a').attr('href')).toBe(
        'mailto:a%2Bb%3Fc%3Dd@example.gov.uk'
      )
    })

    test.each([
      [
        'the API failing',
        () => apiError(500, 'UNEXPECTED'),
        statusCodes.serviceUnavailable
      ],
      [
        'a response the UI cannot read',
        () => peoplePage([{ type: 'people' }]),
        statusCodes.badGateway
      ]
    ])('Should show the problem page for %s', async (_name, answer, status) => {
      stubPeople(answer)

      const { response, $ } = await createBrowser(server).get(listAddress)

      expect(response.statusCode).toBe(status)
      expect(normalise($('h1').text())).toBe(problemTitle)
    })

    test('Should have no accessibility problems', async () => {
      stubPeople(() =>
        peoplePage(
          [
            personResource(),
            personResource({ id: ids.otherPerson, status: 'unavailable' })
          ],
          { totalPages: 2, total: 12 }
        )
      )
      const { response } = await createBrowser(server).get(listAddress)

      await expectNoAccessibilityViolations(response.payload)
    })

    test('Should have no accessibility problems with nobody registered', async () => {
      stubPeople(() => peoplePage([], { total: 0, totalPages: 0 }))
      const { response } = await createBrowser(server).get(listAddress)

      await expectNoAccessibilityViolations(response.payload)
    })
  })
})
