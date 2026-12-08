import { statusCodes } from '#/server/common/constants/status-codes.js'
import { clearReferenceDataCache } from '#/server/common/helpers/catalogue-api/reference-data.js'
import { createServer } from '#/server/server.js'
import { captureLogs, normalise } from '#/test-helpers/admin.js'
import { expectNoAccessibilityViolations } from '#/test-helpers/axe.js'
import { createBrowser } from '#/test-helpers/browser.js'
import {
  addAddress,
  base,
  ids,
  relatedAddress,
  relatedDocument,
  relationshipResource,
  stubRelatedApi,
  targetResource
} from '#/test-helpers/related-resources.js'

/**
 * The summary of a data asset's related resources (UI-PAGES.md section 5.9,
 * S16): each under how it is related, with a Remove link that names it.
 */

describe('The related resources summary (UI-PAGES.md section 5.9, S16)', () => {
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

  /** Each group as its heading and its rows, as the page shows them */
  function groupsOf($) {
    return $('main h2.govuk-heading-m')
      .toArray()
      .map((heading) => {
        const list = $(heading).nextAll('.govuk-summary-list').first()
        return {
          heading: normalise($(heading).text()),
          rows: list
            .children('.govuk-summary-list__row')
            .toArray()
            .map((row) => {
              const action = $(row).find('.govuk-summary-list__actions a')
              const key = $(row).children('.govuk-summary-list__key')
              return {
                target: normalise(key.text()),
                href: key.find('a').attr('href') ?? null,
                description: normalise(
                  $(row).children('.govuk-summary-list__value').text()
                ),
                remove: action.attr('href') ?? null,
                hidden: normalise(action.find('.govuk-visually-hidden').text())
              }
            })
        }
      })
  }

  test('Should list each related resource under how it is related, with a Remove link that names it, as the API gives it', async () => {
    stubRelatedApi()

    const { response, $ } = await createBrowser(server).get(relatedAddress)

    expect(response.statusCode).toBe(statusCodes.ok)
    expect($('title').text()).toContain(
      'Related resources: Example Animal Movements – Livestock Data Catalogue'
    )
    expect(normalise($('h1').text())).toBe('Related resources')
    expect(normalise($('.govuk-caption-l').text())).toBe(
      'Example Animal Movements'
    )
    const remove = (id) => `${relatedAddress}/${id}/remove`
    expect(groupsOf($)).toEqual([
      {
        heading: 'Derived from',
        rows: [
          {
            target: 'Example Source Data (DA11112)',
            href: null,
            description: 'Not provided',
            remove: remove(ids.derived),
            hidden: 'Example Source Data (DA11112)'
          },
          {
            target: 'https://www.example.gov.uk/guidance',
            href: 'https://www.example.gov.uk/guidance',
            description: 'Collection guidance',
            remove: remove(ids.external),
            hidden: 'https://www.example.gov.uk/guidance'
          },
          {
            target: 'Example Hidden Draft (DA11114)',
            href: null,
            description: 'Not provided',
            remove: remove(ids.hidden),
            hidden: 'Example Hidden Draft (DA11114)'
          },
          {
            target: 'http://www.example.gov.uk/plain',
            href: null,
            description: 'Not provided',
            remove: remove(ids.insecure),
            hidden: 'http://www.example.gov.uk/plain'
          },
          {
            target: 'DA11115',
            href: null,
            description: 'Not provided',
            remove: remove(ids.unseen),
            hidden: 'DA11115'
          }
        ]
      }
    ])
    expect($('.govuk-back-link').attr('href')).toBe(base)
    await expectNoAccessibilityViolations(response.payload)
  })

  test('Should show a related data asset the user cannot see by its identifier only, as the API gives it', async () => {
    stubRelatedApi()

    const { $ } = await createBrowser(server).get(relatedAddress)

    const [{ rows }] = groupsOf($)
    const unseen = rows.find(({ remove }) => remove.includes(ids.unseen))
    expect(unseen.target).toBe('DA11115')
    expect(unseen.href).toBeNull()
  })

  test('Should link only an https address, and show any other as text', async () => {
    stubRelatedApi()

    const { $ } = await createBrowser(server).get(relatedAddress)

    expect(
      $('.govuk-summary-list__key a')
        .toArray()
        .map((link) => $(link).attr('href'))
    ).toEqual(['https://www.example.gov.uk/guidance'])
    expect($('main').text()).toContain('http://www.example.gov.uk/plain')
  })

  test('Should group by the type, in the order of the list of types, then any type the list does not have', async () => {
    const relationships = [
      relationshipResource({
        id: ids.derived,
        type: 'REPLACED_BY',
        target: 'DA11112'
      }),
      relationshipResource({
        id: ids.external,
        type: 'DERIVED_FROM',
        target: 'https://www.example.gov.uk/a'
      }),
      relationshipResource({
        id: ids.hidden,
        type: 'REPLACED_BY',
        target: 'https://www.example.gov.uk/b'
      }),
      relationshipResource({
        id: ids.insecure,
        type: 'MADE_UP_TYPE',
        target: 'https://www.example.gov.uk/c'
      })
    ]
    stubRelatedApi({
      document: relatedDocument({
        relationships,
        targets: [targetResource('DA11112', 'Example Source Data')]
      })
    })

    const { $ } = await createBrowser(server).get(relatedAddress)

    expect(
      groupsOf($).map(({ heading, rows }) => [
        heading,
        rows.map(({ target }) => target)
      ])
    ).toEqual([
      ['Derived from', ['https://www.example.gov.uk/a']],
      [
        'Replaced by',
        ['Example Source Data (DA11112)', 'https://www.example.gov.uk/b']
      ],
      ['Name not available', ['https://www.example.gov.uk/c']]
    ])
  })

  test('Should show the description, and "Not provided" when there is none', async () => {
    stubRelatedApi({
      document: relatedDocument({
        relationships: [
          relationshipResource({
            id: ids.derived,
            target: 'DA11112',
            description: 'Movements are derived from it'
          }),
          relationshipResource({
            id: ids.external,
            target: 'https://www.example.gov.uk/a',
            description: ''
          })
        ],
        targets: [targetResource('DA11112', 'Example Source Data')]
      })
    })

    const { $ } = await createBrowser(server).get(relatedAddress)

    expect(groupsOf($)[0].rows.map(({ description }) => description)).toEqual([
      'Movements are derived from it',
      'Not provided'
    ])
  })

  test('Should say there are none, and offer to add one, when there are no related resources', async () => {
    stubRelatedApi({ document: relatedDocument({ relationships: [] }) })

    const { response, $ } = await createBrowser(server).get(relatedAddress)

    expect(normalise($('main p.govuk-body').first().text())).toBe(
      'There are no related resources.'
    )
    expect($('.govuk-summary-list')).toHaveLength(0)
    expect(
      $('main a.govuk-button[href]').attr('href'),
      'the Add a related resource button'
    ).toBe(addAddress)
    await expectNoAccessibilityViolations(response.payload)
  })

  test('Should have an "Add a related resource" button, and a link back to the data asset', async () => {
    stubRelatedApi()

    const { $ } = await createBrowser(server).get(relatedAddress)

    const button = $('main a.govuk-button')
    expect(normalise(button.text())).toBe('Add a related resource')
    expect(button.attr('href')).toBe(addAddress)
    const back = $('main p.govuk-body a')
    expect(normalise(back.text())).toBe('Return to Example Animal Movements')
    expect(back.attr('href')).toBe(base)
  })

  test('Should not warn on a published data asset, because a related resource is not a material change', async () => {
    stubRelatedApi({ document: relatedDocument({ state: 'PUBLISHED' }) })

    const { $ } = await createBrowser(server).get(relatedAddress)

    expect($('.govuk-warning-text')).toHaveLength(0)
  })

  test('Should have no Remove link and no Add button on a retired data asset, which cannot change', async () => {
    stubRelatedApi({ document: relatedDocument({ state: 'RETIRED' }) })

    const { response, $ } = await createBrowser(server).get(relatedAddress)

    expect($('.govuk-summary-list__actions')).toHaveLength(0)
    expect($('main a.govuk-button')).toHaveLength(0)
    expect($('.govuk-summary-list__row')).toHaveLength(5)
    await expectNoAccessibilityViolations(response.payload)
  })

  test('Should show text from the API as text, never as markup', async () => {
    const relationships = [
      relationshipResource({
        id: ids.derived,
        target: 'DA11112',
        description: '<script>alert(1)</script>'
      })
    ]
    stubRelatedApi({
      document: relatedDocument({
        relationships,
        targets: [targetResource('DA11112', '<img src=x onerror=alert(1)>')]
      })
    })

    const { $ } = await createBrowser(server).get(relatedAddress)

    expect($('main script')).toHaveLength(0)
    expect($('main img')).toHaveLength(0)
    expect(groupsOf($)[0].rows[0].description).toBe('<script>alert(1)</script>')
    expect(groupsOf($)[0].rows[0].target).toBe(
      '<img src=x onerror=alert(1)> (DA11112)'
    )
  })

  test('Should leave out a Remove link for a relationship whose ID is not one, so nothing else becomes part of an address', async () => {
    const odd = relationshipResource({
      id: 'not-a-uuid',
      target: 'https://www.example.gov.uk/a'
    })
    stubRelatedApi({ document: relatedDocument({ relationships: [odd] }) })

    const { $ } = await createBrowser(server).get(relatedAddress)

    expect(groupsOf($)[0].rows[0].remove).toBeNull()
  })

  test('Should show "Page not found" when the API says the user does not manage the data asset', async () => {
    const document = relatedDocument()
    document.data.meta.permissions.canManage = false
    stubRelatedApi({ document })

    const { response } = await createBrowser(server).get(relatedAddress)

    expect(response.statusCode).toBe(statusCodes.notFound)
  })
})
