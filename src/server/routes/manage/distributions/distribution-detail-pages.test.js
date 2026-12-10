import { statusCodes } from '#/server/common/constants/status-codes.js'
import { clearReferenceDataCache } from '#/server/common/helpers/catalogue-api/reference-data.js'
import { createServer } from '#/server/server.js'
import { captureLogs, normalise } from '#/test-helpers/admin.js'
import { expectNoAccessibilityViolations } from '#/test-helpers/axe.js'
import { createBrowser } from '#/test-helpers/browser.js'
import { backendRequests } from '#/test-helpers/catalogue-api.js'
import { apiError, queryOf } from '#/test-helpers/catalogue-stubs.js'
import {
  asFetchResponse,
  exampleResponse,
  openApi
} from '#/test-helpers/openapi.js'
import {
  dataService,
  defaultServices,
  distribution,
  distributionsAddress,
  distributionsDocument,
  ids,
  relationshipsOf,
  stubDistributionApi,
  submitForm
} from '#/test-helpers/distributions.js'
import { fieldErrorAnswer, listAnswer } from '#/test-helpers/records.js'

/**
 * What the pages that give a distribution its addresses, data service, version
 * and size ask and send (UI-PAGES.md section 5.7, S18, S24).
 */

const apiAddress = `${distributionsAddress}/${ids.api}`
const streamAddress = `${distributionsAddress}/${ids.stream}`
const mustStayComplete =
  'Catalogue users can still see this data asset, so it must keep everything it needs to be published'
const accessInvalid =
  'Enter the access address in the correct format, like https://api.example.com/movements'
const downloadInvalid =
  'Enter the download address in the correct format, like https://www.example.com/movements.csv'
const brokerInvalid =
  'Enter the broker address in the correct format, like amqps://broker.example.com'
const endpointInvalid =
  'Enter the endpoint address in the correct format, like https://api.example.com/movements'

describe('The addresses, data service, version and size of a distribution (UI-PAGES.md section 5.7)', () => {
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

  const changes = (state) =>
    state.requests.filter(({ method }) => method !== 'GET')
  const summaryOf = ($) =>
    $('.govuk-error-summary__list a')
      .toArray()
      .map((link) => [normalise($(link).text()), $(link).attr('href')])
  const labelsOf = ($) =>
    $('main form label')
      .toArray()
      .map((label) => normalise($(label).text()))

  describe('Where can people get it?', () => {
    const address = `${apiAddress}/addresses`

    test('Should ask for an access address and a download address of a distribution that is not an event stream, in boxes that are not spell-checked, with the saved ones in them', async () => {
      stubDistributionApi()

      const { $ } = await createBrowser(server).get(address)

      expect(labelsOf($)).toEqual([
        'Access address (optional)',
        'Download address (optional)'
      ])
      expect($('#accessReference').val()).toBe(
        'https://api.example.gov.uk/movements'
      )
      expect($('#downloadReference').val()).toBe(
        'https://data.example.gov.uk/movements.json'
      )
      for (const input of $('main form input[type="text"]').toArray()) {
        expect($(input).attr('spellcheck')).toBe('false')
      }
      expect(normalise($('h1').text())).toBe('Where can people get it?')
      expect($('legend')).toHaveLength(0)
    })

    test('Should also ask for a broker address and a topic when the distribution is an event stream', async () => {
      stubDistributionApi()

      const { $ } = await createBrowser(server).get(
        `${streamAddress}/addresses`
      )

      expect(labelsOf($)).toEqual([
        'Access address (optional)',
        'Download address (optional)',
        'Broker address (optional)',
        'Topic (optional)'
      ])
      expect($('#brokerReference').val()).toBe(
        'amqps://broker.example.gov.uk:5671'
      )
      expect($('#topicName').val()).toBe('example.movements')
      expect($('#topicName').attr('spellcheck')).toBe('false')
    })

    test('Should tell the user not to put keys, tokens or passwords in an address, on every address, and in the box that describes it', async () => {
      stubDistributionApi()

      const { $ } = await createBrowser(server).get(
        `${streamAddress}/addresses`
      )

      for (const id of [
        'accessReference',
        'downloadReference',
        'brokerReference'
      ]) {
        expect(normalise($(`#${id}-hint`).text()), id).toBe(
          'Do not include keys, tokens or passwords in the address'
        )
        expect($(`#${id}`).attr('aria-describedby'), id).toContain(`${id}-hint`)
      }
      // The topic is not an address
      expect($('#topicName-hint')).toHaveLength(0)
    })

    test('Should stop asking for them when the API has cleared them because the type stopped being an event stream', async () => {
      const state = stubDistributionApi()
      const browser = createBrowser(server)
      const before = await browser.get(`${streamAddress}/addresses`)
      state.document = distributionsDocument({
        distributions: [
          distribution({
            id: ids.stream,
            attributes: { name: 'Example Movements Events' },
            relationships: relationshipsOf({ type: 'API' })
          })
        ]
      })

      const after = await browser.get(`${streamAddress}/addresses`)

      expect(labelsOf(before.$)).toHaveLength(4)
      expect(labelsOf(after.$)).toHaveLength(2)
    })

    test('Should send the addresses it asked for, and null for one left blank, and never a broker or a topic for a distribution that is not an event stream', async () => {
      const state = stubDistributionApi()

      await submitForm(server, address, {
        accessReference: 'https://new.example.gov.uk/access',
        downloadReference: '',
        brokerReference: 'amqps://broker.example.gov.uk',
        topicName: 'example.topic'
      })

      expect(changes(state)[0].document.data.attributes).toEqual({
        accessReference: 'https://new.example.gov.uk/access',
        downloadReference: null
      })
    })

    test('Should save a broker reference with amqps, as text', async () => {
      const state = stubDistributionApi()

      const { response } = await submitForm(
        server,
        `${streamAddress}/addresses`,
        {
          accessReference: 'http://events.example.gov.uk/guide',
          downloadReference: '',
          brokerReference: 'amqps://broker.example.gov.uk:5671',
          topicName: 'example.movements.v2'
        }
      )

      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(changes(state)[0].document.data.attributes).toEqual({
        accessReference: 'http://events.example.gov.uk/guide',
        downloadReference: null,
        brokerReference: 'amqps://broker.example.gov.uk:5671',
        topicName: 'example.movements.v2'
      })
    })

    test.each(['amqp', 'mqtts', 'mqtt', 'kafka', 'https', 'http'])(
      'Should accept a broker address with %s',
      async (scheme) => {
        stubDistributionApi()

        const { response } = await submitForm(
          server,
          `${streamAddress}/addresses`,
          {
            accessReference: '',
            downloadReference: '',
            brokerReference: `${scheme}://broker.example.gov.uk`,
            topicName: ''
          }
        )

        expect(response.statusCode).toBe(statusCodes.seeOther)
      }
    )

    test.each([
      ['ftp://files.example.gov.uk', 'accessReference', accessInvalid],
      ['example.gov.uk/movements', 'accessReference', accessInvalid],
      ['https://example.gov.uk/a b', 'downloadReference', downloadInvalid],
      ['amqps://broker.example.gov.uk', 'downloadReference', downloadInvalid]
    ])(
      'Should refuse the web address %j, with the words for its field, and send nothing',
      async (answer, field, message) => {
        const state = stubDistributionApi()

        const { response, $ } = await submitForm(server, address, {
          accessReference: '',
          downloadReference: '',
          [field]: answer
        })

        expect(response.statusCode).toBe(statusCodes.badRequest)
        expect(summaryOf($)).toEqual([[message, `#${field}`]])
        expect($(`#${field}`).val()).toBe(answer)
        expect(changes(state)).toHaveLength(0)
      }
    )

    test.each([
      ['https://api.example.gov.uk/movements?api_key=abc', 'accessReference'],
      ['http://files.example.gov.uk/m.csv?Signature=abc', 'downloadReference'],
      ['amqps://broker.example.gov.uk:5671/?password=abc', 'brokerReference']
    ])(
      'Should refuse %j, which has a credential in it, with a clear message, and send nothing',
      async (answer, field) => {
        const state = stubDistributionApi()

        const { response, $ } = await submitForm(
          server,
          `${streamAddress}/addresses`,
          {
            accessReference: '',
            downloadReference: '',
            brokerReference: '',
            topicName: '',
            [field]: answer
          }
        )

        expect(response.statusCode).toBe(statusCodes.badRequest)
        expect(summaryOf($)).toEqual([
          ['Remove keys, tokens and passwords from the address', `#${field}`]
        ])
        expect($(`#${field}`).val()).toBe(answer)
        expect(changes(state)).toHaveLength(0)
      }
    )

    test('Should refuse a broker address that is not one, and a topic or an address that is too long, all at once', async () => {
      const state = stubDistributionApi()

      const { response, $ } = await submitForm(
        server,
        `${streamAddress}/addresses`,
        {
          accessReference: `https://example.gov.uk/${'a'.repeat(2048)}`,
          downloadReference: '',
          brokerReference: 'ws://broker.example.gov.uk',
          topicName: 't'.repeat(201)
        }
      )

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(summaryOf($)).toEqual([
        [
          'Access address must be 2,048 characters or fewer',
          '#accessReference'
        ],
        [brokerInvalid, '#brokerReference'],
        ['Topic must be 200 characters or fewer', '#topicName']
      ])
      expect(changes(state)).toHaveLength(0)
    })

    test.each([
      ['accessReference', 'INVALID_URI', accessInvalid],
      ['downloadReference', 'INVALID_URI', downloadInvalid],
      [
        'accessReference',
        'TOO_LONG',
        'Access address must be 2,048 characters or fewer'
      ]
    ])(
      'Should show what the API says about %s (%s) on the field',
      async (member, code, message) => {
        stubDistributionApi({
          answer: () =>
            fieldErrorAnswer(400, code, `/data/attributes/${member}`)
        })

        const { response, $ } = await submitForm(server, address, {
          accessReference: 'https://example.gov.uk',
          downloadReference: ''
        })

        expect(response.statusCode).toBe(statusCodes.badRequest)
        expect(summaryOf($)).toEqual([[message, `#${member}`]])
      }
    )

    test('Should say a deprecated data asset must keep everything it needs, on the first field', async () => {
      stubDistributionApi({
        document: distributionsDocument({ state: 'DEPRECATED' }),
        answer: () => apiError(409, 'DEPRECATED_MUST_STAY_COMPLETE')
      })

      const { $ } = await submitForm(server, address, {
        accessReference: '',
        downloadReference: ''
      })

      expect(summaryOf($)).toEqual([[mustStayComplete, '#accessReference']])
    })
  })

  describe('Which data service delivers it?', () => {
    const address = `${apiAddress}/data-service`

    test('Should offer each data service by title with its endpoint address as the hint, then an "or" divider, "None" and "Add a new data service", with the saved one chosen', async () => {
      stubDistributionApi()

      const { $ } = await createBrowser(server).get(address)

      expect(
        $('.govuk-radios > *')
          .toArray()
          .map((item) => normalise($(item).text()))
      ).toEqual([
        'Example Events Service amqps://events.example.gov.uk',
        'Example Movements Service https://api.example.gov.uk/',
        'or',
        'None',
        'Add a new data service'
      ])
      expect($('.govuk-radios__input:checked').attr('value')).toBe(ids.service)
      expect($('.govuk-hint').first().hasClass('app-break-anywhere')).toBe(true)
    })

    test("Should offer the contract's data services, one of which has no endpoint address, by its title alone with no hint", async () => {
      stubDistributionApi({
        overrides: {
          'GET /v1/data-services': () =>
            asFetchResponse(exampleResponse('/v1/data-services', 'get', 200))
        }
      })

      const { $, response } = await createBrowser(server).get(address)

      expect(
        $('.govuk-radios > *')
          .toArray()
          .map((item) => normalise($(item).text()))
      ).toEqual([
        'Example Movements Service https://api.example.gov.uk/movements-service',
        'Example Reporting Service',
        'or',
        'None',
        'Add a new data service'
      ])
      expect($('.govuk-radios__hint')).toHaveLength(1)
      await expectNoAccessibilityViolations(response.payload)
    })

    test('Should choose nothing when the distribution has no data service', async () => {
      stubDistributionApi()

      const { $ } = await createBrowser(server).get(
        `${streamAddress}/data-service`
      )

      expect($('.govuk-radios__input:checked')).toHaveLength(0)
    })

    test('Should read every data service, 100 to a page, following the links to the end, however many there are', async () => {
      const services = Array.from({ length: 230 }, (_, index) =>
        dataService({
          id: `00000000-0000-4000-8000-${String(3000 + index).padStart(12, '0')}`,
          title: `Service ${String(index).padStart(3, '0')}`,
          endpoint: `https://service-${index}.example.gov.uk`
        })
      )
      stubDistributionApi({
        overrides: {
          'GET /v1/data-services': (request) => {
            const query = queryOf(request)
            const page = Number(query.get('page[number]') ?? 1)
            const size = Number(query.get('page[size]'))
            return listAnswer(services.slice((page - 1) * size, page * size), {
              path: '/v1/data-services',
              page,
              size,
              total: services.length,
              totalPages: Math.ceil(services.length / size)
            })
          }
        }
      })

      const { $ } = await createBrowser(server).get(address)

      expect($('input[name="dataService"]')).toHaveLength(230 + 2)
      const reads = backendRequests().filter(
        ({ url }) => new URL(url).pathname === '/v1/data-services'
      )
      expect(reads).toHaveLength(3)
      for (const read of reads) {
        expect(queryOf(read).get('page[size]')).toBe('100')
      }
    })

    test('Should link the distribution to the data service chosen, and nothing else', async () => {
      const state = stubDistributionApi()

      const { response } = await submitForm(server, address, {
        dataService: ids.otherService
      })

      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(response.headers.location).toBe(distributionsAddress)
      expect(changes(state)[0].document).toEqual({
        data: {
          type: 'distributions',
          id: ids.api,
          relationships: {
            dataService: {
              data: { type: 'dataServices', id: ids.otherService }
            }
          }
        }
      })
    })

    test('Should remove the data service for "None"', async () => {
      const state = stubDistributionApi()

      await submitForm(server, address, { dataService: 'none' })

      expect(changes(state)[0].document.data.relationships.dataService).toEqual(
        { data: null }
      )
    })

    test('Should save nothing for "Add a new data service", and go to the page that adds one, which goes on from here', async () => {
      const state = stubDistributionApi()

      const { response } = await submitForm(server, address, {
        dataService: 'new'
      })

      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(response.headers.location).toBe(`${apiAddress}/add-data-service`)
      expect(changes(state)).toHaveLength(0)
    })

    test('Should keep the user in the steps of adding when they choose to add a data service', async () => {
      stubDistributionApi()
      const browser = createBrowser(server)
      await browser.get(`${address}?adding=yes`)

      const { response, $ } = await browser.post(address, {
        revision: '3',
        adding: 'yes',
        dataService: 'new'
      })

      expect(response.headers.location).toBe(
        `${apiAddress}/add-data-service?adding=yes`
      )
      expect($('input[name="adding"]')).toHaveLength(0)
    })

    test.each([
      ['nothing chosen', {}],
      [
        'a data service that was not offered',
        { dataService: ids.createdService }
      ]
    ])(
      'Should refuse %s, with the message that says to select one or None',
      async (_name, fields) => {
        const state = stubDistributionApi()

        const { response, $ } = await submitForm(server, address, fields)

        expect(response.statusCode).toBe(statusCodes.badRequest)
        expect(summaryOf($)).toEqual([
          ['Select the data service, or select None', '#dataService']
        ])
        expect(changes(state)).toHaveLength(0)
      }
    )

    test('Should show the same message when the API does not know the data service', async () => {
      stubDistributionApi({
        answer: () =>
          fieldErrorAnswer(
            404,
            'UNKNOWN_DATA_SERVICE',
            '/data/relationships/dataService'
          )
      })

      const { response, $ } = await submitForm(server, address, {
        dataService: ids.otherService
      })

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(summaryOf($)[0][0]).toBe('Select the data service, or select None')
    })
  })

  describe('Add a new data service', () => {
    const address = `${apiAddress}/add-data-service`
    const typed = {
      titleName: 'Example New Service',
      endpointReference: 'https://new.example.gov.uk/service'
    }

    test('Should ask for a title and an endpoint address that is not spell-checked, with no answer filled in, and name its button', async () => {
      stubDistributionApi()

      const { $ } = await createBrowser(server).get(address)

      expect(labelsOf($)).toEqual(['Title', 'Endpoint address (optional)'])
      expect(normalise($('#titleName-hint').text())).toBe(
        'For example, Livestock Movements API'
      )
      expect($('#endpointReference').attr('spellcheck')).toBe('false')
      expect(normalise($('#endpointReference-hint').text())).toBe(
        'Do not include keys, tokens or passwords in the address'
      )
      expect($('#titleName').val() ?? '').toBe('')
      expect(normalise($('main form button').text())).toBe('Add data service')
    })

    test('Should add the data service, with no revision because it is in a list of its own, then link the distribution to it with the revision the page was opened at', async () => {
      const state = stubDistributionApi()

      const { response } = await submitForm(server, address, typed)

      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(response.headers.location).toBe(distributionsAddress)
      const [post, patch] = changes(state)
      expect(post).toMatchObject({
        method: 'POST',
        path: '/v1/data-services',
        ifMatch: null
      })
      expect(post.document).toEqual({
        data: { type: 'dataServices', attributes: typed }
      })
      expect(patch.method).toBe('PATCH')
      expect(patch.path).toBe(
        `/v1/data-assets/DA11115/distributions/${ids.api}`
      )
      expect(patch.ifMatch).toBe('"3"')
      expect(patch.document).toEqual({
        data: {
          type: 'distributions',
          id: ids.api,
          relationships: {
            dataService: {
              data: { type: 'dataServices', id: ids.createdService }
            }
          }
        }
      })
    })

    test('Should add a data service with no endpoint address, sending no endpointReference at all, then link the distribution to it', async () => {
      const state = stubDistributionApi()

      const { response } = await submitForm(server, address, {
        titleName: typed.titleName,
        endpointReference: ''
      })

      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(response.headers.location).toBe(distributionsAddress)
      const [post, patch] = changes(state)
      expect(post.document).toEqual({
        data: {
          type: 'dataServices',
          attributes: { titleName: typed.titleName }
        }
      })
      // The same shape as the contract's own example of adding one with no endpoint
      const { data: contractExample } =
        openApi.paths['/v1/data-services'].post.requestBody.content[
          'application/vnd.api+json'
        ].examples.addWithNoEndpoint.value
      expect(Object.keys(post.document.data)).toEqual(
        Object.keys(contractExample)
      )
      expect(Object.keys(post.document.data.attributes)).toEqual(
        Object.keys(contractExample.attributes)
      )
      expect(patch.path).toBe(
        `/v1/data-assets/DA11115/distributions/${ids.api}`
      )
    })

    test('Should treat an endpoint address of only spaces as no address', async () => {
      const state = stubDistributionApi()

      const { response } = await submitForm(server, address, {
        titleName: typed.titleName,
        endpointReference: '   '
      })

      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(changes(state)[0].document.data.attributes).toEqual({
        titleName: typed.titleName
      })
    })

    test('Should accept an http endpoint address, as the API does', async () => {
      stubDistributionApi()

      const { response } = await submitForm(server, address, {
        ...typed,
        endpointReference: 'http://new.example.gov.uk'
      })

      expect(response.statusCode).toBe(statusCodes.seeOther)
    })

    test.each([
      ['no title', { titleName: '' }, 'Enter a title', '#titleName'],
      [
        'a title over 200 characters',
        { titleName: 't'.repeat(201) },
        'Title must be 200 characters or fewer',
        '#titleName'
      ],
      [
        'an endpoint address that is not an address',
        { endpointReference: 'api.example.gov.uk' },
        endpointInvalid,
        '#endpointReference'
      ],
      [
        'a broker address, which is not a web address',
        { endpointReference: 'amqps://broker.example.gov.uk' },
        endpointInvalid,
        '#endpointReference'
      ],
      [
        'an endpoint address over 2,048 characters',
        { endpointReference: `https://example.gov.uk/${'a'.repeat(2048)}` },
        'Endpoint address must be 2,048 characters or fewer',
        '#endpointReference'
      ]
    ])(
      'Should refuse %s, and send nothing',
      async (_name, fields, message, target) => {
        const state = stubDistributionApi()

        const { response, $ } = await submitForm(server, address, {
          ...typed,
          ...fields
        })

        expect(response.statusCode).toBe(statusCodes.badRequest)
        expect(summaryOf($)).toEqual([[message, target]])
        expect(changes(state)).toHaveLength(0)
      }
    )

    test.each([
      [
        'TITLE_NAME_IN_USE',
        409,
        '/data/attributes/titleName',
        'A data service with this title already exists',
        '#titleName'
      ],
      [
        'INVALID_URI',
        400,
        '/data/attributes/endpointReference',
        endpointInvalid,
        '#endpointReference'
      ]
    ])(
      'Should show %s on its field, keep the answers and not link the distribution',
      async (code, status, pointer, message, target) => {
        const state = stubDistributionApi({
          answer: () => fieldErrorAnswer(status, code, pointer)
        })

        const { response, $ } = await submitForm(server, address, typed)

        expect(response.statusCode).toBe(statusCodes.badRequest)
        expect(summaryOf($)).toEqual([[message, target]])
        expect($('#titleName').val()).toBe(typed.titleName)
        expect(changes(state)).toHaveLength(1)
      }
    )

    describe('When someone else changed the data asset after the data service was added (412)', () => {
      const linkPath = `PATCH /v1/data-assets/DA11115/distributions/${ids.api}`
      const newService = dataService({
        id: ids.createdService,
        title: typed.titleName,
        endpoint: typed.endpointReference
      })

      function stubRefusedLink() {
        const state = stubDistributionApi({
          overrides: { [linkPath]: () => apiError(412, 'REVISION_MISMATCH') }
        })
        return state
      }

      test('Should say the data service was added and not linked, with a link to choose it, and not add it again', async () => {
        const state = stubRefusedLink()
        const browser = createBrowser(server)
        await browser.get(address)
        state.revision = 5

        const { response, $ } = await browser.post(address, {
          revision: '3',
          ...typed
        })

        expect(response.statusCode).toBe(statusCodes.conflict)
        expect(normalise($('h1').text())).toBe('Example New Service was added')
        expect(normalise($('main p.govuk-body').first().text())).toBe(
          'Someone else changed this data asset after you opened the page, so Example New Service was not linked to Example Movements API.'
        )
        expect(
          $('main a:contains("Choose the data service")').attr('href')
        ).toBe(`${apiAddress}/data-service`)
        expect($('.govuk-error-summary')).toHaveLength(0)
        // The data service was added once, and is not added again
        expect(
          changes(state).map(({ method, path }) => `${method} ${path}`)
        ).toEqual(['POST /v1/data-services'])
        await expectNoAccessibilityViolations(response.payload)
      })

      test('Should lead back to the question with the user still in the steps of adding, and from "Check before you publish"', async () => {
        stubRefusedLink()
        const browser = createBrowser(server)
        await browser.get(address)

        const { $ } = await browser.post(address, {
          revision: '3',
          adding: 'yes',
          return: 'publish',
          ...typed
        })

        expect(
          $('main a:contains("Choose the data service")').attr('href')
        ).toBe(`${apiAddress}/data-service?adding=yes&return=publish`)
      })

      test('Should offer the data service that was added on the question, so it can be chosen and linked, without adding it a second time', async () => {
        const state = stubDistributionApi({
          services: [...defaultServices(), newService],
          overrides: {
            [`PATCH /v1/data-assets/DA11115/distributions/${ids.api}`]: () =>
              apiError(412, 'REVISION_MISMATCH')
          }
        })
        const browser = createBrowser(server)
        await browser.get(address)
        const refused = await browser.post(address, {
          revision: '3',
          ...typed
        })

        const question = await browser.get(
          refused.$('main a:contains("Choose the data service")').attr('href')
        )

        expect(
          question
            .$('.govuk-radios__item label')
            .toArray()
            .map((label) => normalise(question.$(label).text()))
        ).toContain('Example New Service')
        expect(
          changes(state).filter(({ path }) => path === '/v1/data-services')
        ).toHaveLength(1)
      })

      test('Should log that the data service was added, with its type and ID and the data asset, and nothing that was typed', async () => {
        stubRefusedLink()
        logs.clear()

        await submitForm(server, address, typed)

        const saved = logs.entries.filter(
          ({ args }) => args[0]?.event?.type?.[0] === 'change'
        )
        expect(saved).toHaveLength(1)
        expect(saved[0].args[0].event.action).toBe('data-service-added')
        expect(saved[0].args[0].record).toEqual({
          type: 'dataServices',
          id: ids.createdService,
          dataAsset: 'DA11115'
        })
        expect(JSON.stringify(saved[0].args)).not.toMatch(/Example|example/)
      })

      test('Should escape a title that is made of markup', async () => {
        stubRefusedLink()

        const { response } = await submitForm(server, address, {
          ...typed,
          titleName: '<script>alert(1)</script>'
        })

        expect(response.payload).not.toContain('<script>alert(1)</script>')
      })
    })

    test('Should show the problem page, not the "added" page, when linking is refused for another reason', async () => {
      stubDistributionApi({
        overrides: {
          [`PATCH /v1/data-assets/DA11115/distributions/${ids.api}`]: () =>
            apiError(409, 'ID_MISMATCH')
        }
      })

      const { response } = await submitForm(server, address, typed)

      expect(response.statusCode).toBe(statusCodes.internalServerError)
    })

    test('Should go on to the version and size when adding, and have a back link to the question that asked for it', async () => {
      stubDistributionApi()
      const browser = createBrowser(server)

      const opened = await browser.get(`${address}?adding=yes`)
      const { response } = await browser.post(address, {
        revision: '3',
        adding: 'yes',
        ...typed
      })

      expect(opened.$('.govuk-back-link').attr('href')).toBe(
        `${apiAddress}/data-service?adding=yes`
      )
      expect(opened.$('input[name="adding"]').attr('value')).toBe('yes')
      expect(response.headers.location).toBe(
        `${apiAddress}/version-and-size?adding=yes`
      )
    })
  })

  describe('Version and size (optional)', () => {
    const address = `${apiAddress}/version-and-size`

    test('Should ask for a version and a size in bytes, with the saved ones, the keyboard for numbers, and the unit in the label and after the box', async () => {
      stubDistributionApi()

      const { $ } = await createBrowser(server).get(address)

      expect(labelsOf($)).toEqual([
        'Version (optional)',
        'Size in bytes (optional)'
      ])
      expect($('#versionNumber').val()).toBe('2.0')
      expect($('#byteSizeQuantity').val()).toBe('2500000')
      expect($('#byteSizeQuantity').attr('inputmode')).toBe('numeric')
      expect(normalise($('.govuk-input__suffix').text())).toBe('bytes')
      expect(normalise($('h1').text())).toBe('Version and size (optional)')
    })

    test.each([
      ['2500000', 2500000],
      ['2,500,000', 2500000],
      [' 2 500 000 ', 2500000],
      ['10 bytes', 10],
      ['1,024 bytes', 1024],
      ['0', 0]
    ])(
      'Should accept %j as a size of %d bytes, ignoring spaces, commas and a typed unit',
      async (typed, bytes) => {
        const state = stubDistributionApi()

        await submitForm(server, address, {
          versionNumber: '3.1',
          byteSizeQuantity: typed
        })

        expect(changes(state)[0].document.data.attributes).toEqual({
          versionNumber: '3.1',
          byteSizeQuantity: bytes
        })
      }
    )

    test('Should remove the version and the size when both are left blank', async () => {
      const state = stubDistributionApi()

      await submitForm(server, address, {
        versionNumber: '',
        byteSizeQuantity: ''
      })

      expect(changes(state)[0].document.data.attributes).toEqual({
        versionNumber: null,
        byteSizeQuantity: null
      })
    })

    test.each([
      ['-5', 'Size cannot be negative'],
      ['1.5', 'Size must be a whole number of bytes'],
      ['a lot', 'Size must be a whole number of bytes'],
      ['9007199254740992', 'Size must be 9,007,199,254,740,991 bytes or fewer']
    ])(
      'Should refuse a size of %j, and keep what was typed',
      async (typed, message) => {
        const state = stubDistributionApi()

        const { response, $ } = await submitForm(server, address, {
          versionNumber: '3.1',
          byteSizeQuantity: typed
        })

        expect(response.statusCode).toBe(statusCodes.badRequest)
        expect(summaryOf($)).toEqual([[message, '#byteSizeQuantity']])
        expect($('#byteSizeQuantity').val()).toBe(typed)
        expect(changes(state)).toHaveLength(0)
      }
    )

    test('Should refuse a version over 200 characters', async () => {
      stubDistributionApi()

      const { $ } = await submitForm(server, address, {
        versionNumber: 'v'.repeat(201),
        byteSizeQuantity: ''
      })

      expect(summaryOf($)).toEqual([
        ['Version must be 200 characters or fewer', '#versionNumber']
      ])
    })

    test('Should show what the API says about a negative size, on the size', async () => {
      stubDistributionApi({
        answer: () =>
          fieldErrorAnswer(
            400,
            'NEGATIVE_BYTE_SIZE',
            '/data/attributes/byteSizeQuantity'
          )
      })

      const { $ } = await submitForm(server, address, {
        versionNumber: '',
        byteSizeQuantity: '5'
      })

      expect(summaryOf($)).toEqual([
        ['Size cannot be negative', '#byteSizeQuantity']
      ])
    })

    test('Should say what another user changed the size to, in bytes, when someone else changed it first (412)', async () => {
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
              name: 'Example Movements API',
              versionNumber: '2.0',
              byteSizeQuantity: 4096
            },
            relationships: relationshipsOf()
          })
        ]
      })
      state.revision = 5

      const { $ } = await browser.post(address, {
        revision: '3',
        versionNumber: '2.0',
        byteSizeQuantity: '2500000'
      })

      expect(normalise($('.govuk-error-summary__list').text())).toBe(
        'Someone else changed this to 4,096 bytes. Check your answer, then save it again'
      )
    })
  })
})
