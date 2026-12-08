import { statusCodes } from '#/server/common/constants/status-codes.js'
import { clearReferenceDataCache } from '#/server/common/helpers/catalogue-api/reference-data.js'
import { createServer } from '#/server/server.js'
import { normalise } from '#/test-helpers/admin.js'
import { createBrowser } from '#/test-helpers/browser.js'
import { apiError } from '#/test-helpers/catalogue-stubs.js'
import {
  bareDistribution,
  distribution,
  distributionsAddress,
  distributionsDocument,
  ids,
  relationshipsOf,
  stubDistributionApi,
  submitForm
} from '#/test-helpers/distributions.js'
import { fieldErrorAnswer } from '#/test-helpers/records.js'
import { openApi } from '#/test-helpers/openapi.js'

/**
 * What the pages that add, name and describe a distribution ask and send
 * (UI-PAGES.md section 5.7, S18 to S23): its name and description, and its
 * type, access method, format, authentication and licence.
 */

const apiAddress = `${distributionsAddress}/${ids.api}`
const mustStayComplete =
  'Catalogue users can still see this data asset, so it must keep everything it needs to be published'
const nameInUse = 'This data asset already has a distribution with this name'

describe('Adding and naming a distribution, and the questions about its type (UI-PAGES.md section 5.7)', () => {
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

  const changes = (state) =>
    state.requests.filter(({ method }) => method !== 'GET')

  describe('Add a distribution', () => {
    const address = `${distributionsAddress}/add`

    test('Should ask for a name and a description, with no answer filled in, and the button "Add distribution"', async () => {
      stubDistributionApi()

      const { $ } = await createBrowser(server).get(address)

      expect(
        $('main label')
          .toArray()
          .map((label) => normalise($(label).text()))
      ).toEqual(['Name', 'Description (optional)'])
      expect(normalise($('#name-hint').text())).toBe(
        'For example, Movements API'
      )
      expect(normalise($('#description-hint').text())).toBe(
        'Say what it holds and how it differs from the others – do not include personal data or anything above OFFICIAL'
      )
      expect($('#name').val() ?? '').toBe('')
      expect($('#description').text().trim()).toBe('')
      expect($('.govuk-character-count')).toHaveLength(1)
      expect(normalise($('main form button').text())).toBe('Add distribution')
      expect($('.govuk-back-link').attr('href')).toBe(distributionsAddress)
      expect($('.govuk-caption-l').text()).toContain('Example Animal Movements')
    })

    test('Should send the name only when the description is blank: a new record has no old answer to remove', async () => {
      const state = stubDistributionApi()

      await submitForm(server, address, {
        name: '  Example Feed  ',
        description: ' '
      })

      const [post] = changes(state)
      expect(post.method).toBe('POST')
      expect(post.path).toBe('/v1/data-assets/DA11115/distributions')
      expect(post.ifMatch).toBe('"3"')
      expect(post.document).toEqual({
        data: { type: 'distributions', attributes: { name: 'Example Feed' } }
      })
    })

    test('Should send the description when there is one, with its line breaks as the API counts them', async () => {
      const state = stubDistributionApi()

      await submitForm(server, address, {
        name: 'Example Feed',
        description: 'Line one\r\nLine two'
      })

      expect(changes(state)[0].document.data.attributes).toEqual({
        name: 'Example Feed',
        description: 'Line one\nLine two'
      })
    })

    test('Should go on to the question about its type, for the distribution it made, still adding', async () => {
      stubDistributionApi()

      const { response } = await submitForm(server, address, {
        name: 'Example Feed'
      })

      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(response.headers.location).toBe(
        `${distributionsAddress}/${ids.created}/type?adding=yes`
      )
    })

    test.each([
      [
        'a name over 200 characters',
        { name: 'x'.repeat(201) },
        'Name must be 200 characters or fewer',
        '#name'
      ],
      ['no name', { name: '  ' }, 'Enter a name for the distribution', '#name'],
      [
        'a description over 2,000 characters',
        { name: 'Example Feed', description: 'x'.repeat(2001) },
        'Description must be 2,000 characters or fewer',
        '#description'
      ]
    ])('Should refuse %s', async (_name, fields, message, target) => {
      const state = stubDistributionApi()

      const { response, $ } = await submitForm(server, address, fields)

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(normalise($('.govuk-error-summary__list a').text())).toBe(message)
      expect($('.govuk-error-summary__list a').attr('href')).toBe(target)
      expect(changes(state)).toHaveLength(0)
    })

    test('Should accept 200 characters for the name and 2,000 for the description', async () => {
      const state = stubDistributionApi()

      const { response } = await submitForm(server, address, {
        name: 'x'.repeat(200),
        description: 'y'.repeat(2000)
      })

      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(changes(state)).toHaveLength(1)
    })

    test.each([
      [
        'with the member at fault',
        fieldErrorAnswer(
          409,
          'DISTRIBUTION_NAME_IN_USE',
          '/data/attributes/name'
        )
      ],
      ['with no member at fault', apiError(409, 'DISTRIBUTION_NAME_IN_USE')]
    ])(
      'Should say the data asset already has a distribution with this name, on the name, when the API says so %s',
      async (_name, answer) => {
        stubDistributionApi({ answer: () => answer })

        const { response, $ } = await submitForm(server, address, {
          name: 'Example Movements API'
        })

        expect(response.statusCode).toBe(statusCodes.badRequest)
        expect(normalise($('.govuk-error-summary__list a').text())).toBe(
          nameInUse
        )
        expect($('.govuk-error-summary__list a').attr('href')).toBe('#name')
        expect($('#name').val()).toBe('Example Movements API')
      }
    )

    test('Should say how many a data asset can have, on the name, when the list is full', async () => {
      stubDistributionApi({ answer: () => apiError(409, 'LIST_FULL') })

      const { response, $ } = await submitForm(server, address, {
        name: 'Example Feed'
      })

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(normalise($('.govuk-error-summary__list a').text())).toBe(
        'A data asset can have up to 50 distributions'
      )
      expect($('.govuk-error-summary__list a').attr('href')).toBe('#name')
    })

    test('Should give the limit the contract gives', () => {
      const description =
        openApi.paths['/v1/data-assets/{dataAssetIdentifier}/distributions']
          .post.responses['409'].description

      expect(description).toContain(
        'A data asset can have up to 50 distributions'
      )
    })

    test('Should show the page "You cannot add a distribution to [title]" when the API says the data asset is deprecated, with a link back', async () => {
      stubDistributionApi({
        answer: () => apiError(409, 'DEPRECATED_CANNOT_ADD_DISTRIBUTION'),
        document: distributionsDocument({ state: 'DEPRECATED' })
      })

      const { response, $ } = await submitForm(server, address, {
        name: 'Example Feed'
      })

      expect(response.statusCode).toBe(statusCodes.conflict)
      expect(normalise($('h1').text())).toBe(
        'You cannot add a distribution to Example Animal Movements'
      )
      expect(normalise($('main p.govuk-body').first().text())).toBe(
        'You cannot add a distribution to a deprecated data asset.'
      )
      expect(
        $('main a:contains("Return to the distributions")').attr('href')
      ).toBe(distributionsAddress)
      expect($('.govuk-error-summary')).toHaveLength(0)
    })

    test.each([
      [
        'the member at fault',
        fieldErrorAnswer(400, 'REQUIRED', '/data/attributes/name'),
        'Enter a name for the distribution'
      ],
      [
        'a name too long',
        fieldErrorAnswer(400, 'TOO_LONG', '/data/attributes/name'),
        'Name must be 200 characters or fewer'
      ],
      [
        'a description too long',
        fieldErrorAnswer(400, 'TOO_LONG', '/data/attributes/description'),
        'Description must be 2,000 characters or fewer'
      ]
    ])(
      'Should show an error the API gives for %s on its field',
      async (_name, answer, message) => {
        stubDistributionApi({ answer: () => answer })

        const { response, $ } = await submitForm(server, address, {
          name: 'Example Feed'
        })

        expect(response.statusCode).toBe(statusCodes.badRequest)
        expect(normalise($('.govuk-error-summary__list a').text())).toBe(
          message
        )
      }
    )

    test('Should ignore what a link says about adding, because this page starts it', async () => {
      stubDistributionApi()

      const { response } = await createBrowser(server).get(
        `${address}?adding=yes`
      )

      expect(response.statusCode).toBe(statusCodes.ok)
    })
  })

  describe('The name and description of a distribution', () => {
    const address = `${apiAddress}/name`

    test('Should show the saved name and description', async () => {
      stubDistributionApi()

      const { $ } = await createBrowser(server).get(address)

      expect($('#name').val()).toBe('Example Movements API')
      expect($('#description').text().trim()).toBe(
        'Movements as JSON over HTTPS'
      )
    })

    test('Should send only the name and description, with null to remove a description left blank', async () => {
      const state = stubDistributionApi()

      await submitForm(server, address, {
        name: 'Example Renamed',
        description: ''
      })

      expect(changes(state)[0].document).toEqual({
        data: {
          type: 'distributions',
          id: ids.api,
          attributes: { name: 'Example Renamed', description: null }
        }
      })
    })

    test('Should say what another user changed the name to, when someone else changed it first (412)', async () => {
      const state = stubDistributionApi({
        answer: () => apiError(412, 'REVISION_MISMATCH')
      })
      const browser = createBrowser(server)
      await browser.get(address)
      state.document = distributionsDocument({
        distributions: [
          distribution({
            id: ids.api,
            attributes: {
              name: 'Example Name Set By Someone Else',
              description: 'Movements as JSON over HTTPS'
            },
            relationships: relationshipsOf()
          })
        ]
      })
      state.revision = 5

      const { response, $ } = await browser.post(address, {
        revision: '3',
        name: 'Example Renamed',
        description: 'Movements as JSON over HTTPS'
      })

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(normalise($('.govuk-error-summary__list').text())).toContain(
        'Someone else changed this to Example Name Set By Someone Else. Check your answer, then save it again'
      )
      expect($('#name').val()).toBe('Example Renamed')
    })

    test('Should say a name is in use, on the name', async () => {
      stubDistributionApi({
        answer: () =>
          fieldErrorAnswer(
            409,
            'DISTRIBUTION_NAME_IN_USE',
            '/data/attributes/name'
          )
      })

      const { $ } = await submitForm(server, address, {
        name: 'Example Movements Events'
      })

      expect(normalise($('.govuk-error-message').text())).toContain(nameInUse)
    })
  })

  describe.each([
    {
      slug: 'type',
      member: 'distributionType',
      list: 'distributionTypes',
      names: ['API', 'Event Stream'],
      saved: 'API',
      other: 'EVENT_STREAM',
      message: 'Select the type of distribution'
    },
    {
      slug: 'access-method',
      member: 'accessMethod',
      list: 'accessMethods',
      names: ['REST API', 'Event Bus'],
      saved: 'REST_API',
      other: 'EVENT_BUS',
      message: 'Select how it is accessed'
    },
    {
      slug: 'format',
      member: 'distributionFormat',
      list: 'distributionFormats',
      names: ['JSON', 'CSV'],
      saved: 'JSON',
      other: 'CSV',
      message: 'Select the format'
    },
    {
      slug: 'authentication',
      member: 'authenticationMethod',
      list: 'authenticationMethods',
      names: ['OAuth 2.0', 'None'],
      saved: 'OAUTH2',
      other: 'NONE',
      message: 'Select the authentication it needs, or select None'
    },
    {
      slug: 'licence',
      member: 'licence',
      list: 'licences',
      names: ['Open Government Licence 3.0', 'Not applicable'],
      saved: 'OGL',
      other: 'NOT_APPLICABLE',
      message: 'Select the licence'
    }
  ])('The question "$slug" (a choice from a list)', (page) => {
    const address = `${apiAddress}/${page.slug}`

    test('Should offer every value of the list, by name, with the saved one chosen, as the page heading', async () => {
      stubDistributionApi()

      const { $ } = await createBrowser(server).get(address)

      expect(
        $('.govuk-radios__item label')
          .toArray()
          .map((label) => normalise($(label).text()))
          .sort()
      ).toEqual([...page.names].sort())
      expect($('.govuk-radios__input:checked').attr('value')).toBe(page.saved)
      expect($('legend h1')).toHaveLength(1)
    })

    test('Should choose nothing for a distribution that has no answer yet', async () => {
      stubDistributionApi({
        document: distributionsDocument({ distributions: [bareDistribution()] })
      })

      const { $ } = await createBrowser(server).get(
        `${distributionsAddress}/${ids.bare}/${page.slug}`
      )

      expect($('.govuk-radios__input:checked')).toHaveLength(0)
    })

    test('Should send the one relationship and nothing else, as the API takes it', async () => {
      const state = stubDistributionApi()

      await submitForm(server, address, { [page.member]: page.other })

      expect(changes(state)[0].document).toEqual({
        data: {
          type: 'distributions',
          id: ids.api,
          relationships: {
            [page.member]: { data: { type: page.list, id: page.other } }
          }
        }
      })
    })

    test('Should refuse a value the page did not offer, with the message for no answer, and send nothing', async () => {
      const state = stubDistributionApi()

      const { response, $ } = await submitForm(server, address, {
        [page.member]: 'NOT_OFFERED'
      })

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(normalise($('.govuk-error-summary__list a').text())).toBe(
        page.message
      )
      expect(changes(state)).toHaveLength(0)
    })

    test.each([
      ['/data/relationships/' + page.member, 404, 'UNKNOWN_CODE'],
      ['/data/relationships/' + page.member + '/data', 404, 'UNKNOWN_CODE']
    ])(
      'Should show the message for no answer on the field when the API does not know the code (%s)',
      async (pointer, status, code) => {
        stubDistributionApi({
          answer: () => fieldErrorAnswer(status, code, pointer)
        })

        const { response, $ } = await submitForm(server, address, {
          [page.member]: page.other
        })

        expect(response.statusCode).toBe(statusCodes.badRequest)
        expect(normalise($('.govuk-error-summary__list a').text())).toBe(
          page.message
        )
      }
    )

    test('Should say a deprecated data asset must keep everything it needs, on the question, when the API refuses', async () => {
      stubDistributionApi({
        document: distributionsDocument({ state: 'DEPRECATED' }),
        answer: () => apiError(409, 'DEPRECATED_MUST_STAY_COMPLETE')
      })

      const { response, $ } = await submitForm(server, address, {
        [page.member]: page.other
      })

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(normalise($('.govuk-error-summary__list a').text())).toBe(
        mustStayComplete
      )
    })

    test('Should say what another user changed the answer to, by name, when someone else changed it first (412)', async () => {
      const state = stubDistributionApi({
        answer: () => apiError(412, 'REVISION_MISMATCH')
      })
      const browser = createBrowser(server)
      await browser.get(address)
      state.document = distributionsDocument({
        distributions: [
          distribution({
            id: ids.api,
            attributes: { name: 'Example Movements API' },
            relationships: relationshipsOf({
              type: page.slug === 'type' ? 'EVENT_STREAM' : 'API',
              accessMethod:
                page.slug === 'access-method' ? 'EVENT_BUS' : 'REST_API',
              format: page.slug === 'format' ? 'CSV' : 'JSON',
              authentication:
                page.slug === 'authentication' ? 'NONE' : 'OAUTH2',
              licence: page.slug === 'licence' ? 'NOT_APPLICABLE' : 'OGL'
            })
          })
        ]
      })
      state.revision = 5

      const { $ } = await browser.post(address, {
        revision: '3',
        [page.member]: page.saved
      })

      expect(normalise($('.govuk-error-summary__list').text())).toMatch(
        /Someone else changed this to .+\. Check your answer, then save it again/
      )
      expect($('.govuk-radios__input:checked').attr('value')).toBe(page.saved)
    })
  })

  describe('The format question', () => {
    test('Should give each format its media type as the hint', async () => {
      stubDistributionApi()

      const { $ } = await createBrowser(server).get(`${apiAddress}/format`)

      expect(
        $('.govuk-radios__item')
          .toArray()
          .map((item) => normalise($(item).find('.govuk-hint').text()))
          .sort()
      ).toEqual(['application/json', 'text/csv'])
    })
  })

  describe('The authentication question', () => {
    test('Should put "None" after an "or" divider, as the last choice', async () => {
      stubDistributionApi()

      const { $ } = await createBrowser(server).get(
        `${apiAddress}/authentication`
      )

      const items = $('.govuk-radios > *')
        .toArray()
        .map((item) => normalise($(item).text()))
      expect(items).toEqual(['OAuth 2.0', 'or', 'None'])
    })
  })

  describe('The licence question', () => {
    test('Should say "Use this only where normal licensing does not apply" for "Not applicable", and nothing for the others', async () => {
      stubDistributionApi()

      const { $ } = await createBrowser(server).get(`${apiAddress}/licence`)

      const hints = Object.fromEntries(
        $('.govuk-radios__item')
          .toArray()
          .map((item) => [
            $(item).find('input').attr('value'),
            normalise($(item).find('.govuk-hint').text())
          ])
      )
      expect(hints).toEqual({
        OGL: '',
        NOT_APPLICABLE: 'Use this only where normal licensing does not apply'
      })
    })
  })

  describe('A type that is not an event stream (UI-PAGES.md section 5.7)', () => {
    test('Should send only the type when it stops being an event stream, because the API clears the broker address and the topic', async () => {
      const state = stubDistributionApi()

      await submitForm(server, `${distributionsAddress}/${ids.stream}/type`, {
        distributionType: 'API'
      })

      const [patch] = changes(state)
      expect(patch.path).toBe(
        `/v1/data-assets/DA11115/distributions/${ids.stream}`
      )
      expect(patch.document.data).not.toHaveProperty('attributes')
      expect(Object.keys(patch.document.data.relationships)).toEqual([
        'distributionType'
      ])
    })
  })
})
