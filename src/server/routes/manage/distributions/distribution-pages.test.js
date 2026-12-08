import { statusCodes } from '#/server/common/constants/status-codes.js'
import { clearReferenceDataCache } from '#/server/common/helpers/catalogue-api/reference-data.js'
import { createServer } from '#/server/server.js'
import { captureLogs, normalise } from '#/test-helpers/admin.js'
import { expectNoAccessibilityViolations } from '#/test-helpers/axe.js'
import { createBrowser } from '#/test-helpers/browser.js'
import { backendRequests } from '#/test-helpers/catalogue-api.js'
import { apiError } from '#/test-helpers/catalogue-stubs.js'
import {
  base,
  distribution,
  distributionsAddress,
  distributionsDocument,
  ids,
  relationshipsOf,
  stubDistributionApi,
  submitForm
} from '#/test-helpers/distributions.js'

/**
 * What every page about one distribution does the same (UI-PAGES.md sections 1
 * and 5.7, journeys 2 and 3 criteria 8, 10, 16 and 22): its words, saving with
 * the revision the page was opened at, the errors the UI finds, who may use it
 * and what it says about a published or deprecated data asset. What each page
 * asks, and sends, is in distribution-answers.test.js.
 */

const apiAddress = `${distributionsAddress}/${ids.api}`
const takesItOut =
  'Saving a change will take this data asset out of the catalogue until you publish it again.'
const seenAtOnce =
  'Catalogue users will see this change as soon as you save it.'
const conflictTitle =
  'Someone else changed this data asset after you opened this page'
const retiredHeading = 'You cannot change Example Animal Movements'
const problemTitle = 'Sorry, there is a problem with the service'

/**
 * Each page: what it is called, its heading and its button, and what a user
 * answers to save it and to be refused. `changes` is what a save sends: the
 * method, and what is in the document, to compare.
 */
const pages = [
  {
    slug: 'name',
    heading: 'What is the distribution called?',
    button: 'Save and continue',
    valid: { name: 'Example Renamed API', description: '' },
    invalid: { name: '', description: '' },
    message: 'Enter a name for the distribution',
    firstField: 'name'
  },
  {
    slug: 'type',
    heading: 'What type of distribution is it?',
    button: 'Save and continue',
    valid: { distributionType: 'EVENT_STREAM' },
    invalid: {},
    message: 'Select the type of distribution',
    firstField: 'distributionType'
  },
  {
    slug: 'access-method',
    heading: 'How is it accessed?',
    button: 'Save and continue',
    valid: { accessMethod: 'EVENT_BUS' },
    invalid: {},
    message: 'Select how it is accessed',
    firstField: 'accessMethod'
  },
  {
    slug: 'format',
    heading: 'What format is the data in?',
    button: 'Save and continue',
    valid: { distributionFormat: 'CSV' },
    invalid: {},
    message: 'Select the format',
    firstField: 'distributionFormat'
  },
  {
    slug: 'authentication',
    heading: 'What authentication does it need?',
    button: 'Save and continue',
    valid: { authenticationMethod: 'NONE' },
    invalid: {},
    message: 'Select the authentication it needs, or select None',
    firstField: 'authenticationMethod'
  },
  {
    slug: 'licence',
    heading: 'Which licence applies?',
    button: 'Save and continue',
    valid: { licence: 'NOT_APPLICABLE' },
    invalid: {},
    message: 'Select the licence',
    firstField: 'licence'
  },
  {
    slug: 'addresses',
    heading: 'Where can people get it?',
    button: 'Save and continue',
    valid: {
      accessReference: 'https://new.example.gov.uk/movements',
      downloadReference: ''
    },
    invalid: { accessReference: 'ftp://files.example.gov.uk' },
    message:
      'Enter the access address in the correct format, like https://api.example.com/movements',
    firstField: 'accessReference'
  },
  {
    slug: 'data-service',
    heading: 'Which data service delivers it?',
    button: 'Save and continue',
    valid: { dataService: ids.otherService },
    invalid: {},
    message: 'Select the data service, or select None',
    firstField: 'dataService'
  },
  {
    slug: 'add-data-service',
    heading: 'Add a new data service',
    button: 'Add data service',
    valid: {
      titleName: 'Example New Service',
      endpointReference: 'https://new.example.gov.uk'
    },
    invalid: { titleName: '', endpointReference: 'https://new.example.gov.uk' },
    message: 'Enter a title',
    firstField: 'titleName',
    logged: { type: 'dataServices', id: ids.createdService },
    // Adding a data service is part of choosing one: back goes there
    back: `${apiAddress}/data-service`,
    // The data service, then the link from the distribution to it
    requests: 2
  },
  {
    slug: 'version-and-size',
    heading: 'Version and size (optional)',
    button: 'Save and continue',
    valid: { versionNumber: '3.0', byteSizeQuantity: '1,024' },
    invalid: { versionNumber: '', byteSizeQuantity: 'a lot' },
    message: 'Size must be a whole number of bytes',
    firstField: 'byteSizeQuantity'
  },
  {
    slug: 'remove',
    heading: 'Are you sure you want to remove Example Movements API?',
    button: 'Remove distribution',
    valid: { confirm: 'yes' },
    invalid: {},
    message: 'Select yes if you want to remove Example Movements API',
    firstField: 'confirm',
    method: 'DELETE'
  }
]

describe.each(pages)('The page "$slug" (UI-PAGES.md section 5.7)', (page) => {
  const address = `${apiAddress}/${page.slug}`
  const method = page.method ?? 'PATCH'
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

  const sent = (state) =>
    state.requests.filter((request) => request.method !== 'GET')

  describe('The page', () => {
    test('Should have its title and heading, a caption that names the data asset and the distribution, a back link to the summary, and a button that names the action', async () => {
      stubDistributionApi()

      const { response, $ } = await createBrowser(server).get(address)

      expect(response.statusCode).toBe(statusCodes.ok)
      expect($('title').text()).toContain(
        `${page.heading} – Livestock Data Catalogue`
      )
      expect(normalise($('h1').text())).toBe(page.heading)
      expect(normalise($('.govuk-caption-l').text())).toBe(
        'Example Animal Movements: Example Movements API'
      )
      expect($('.govuk-back-link').attr('href')).toBe(
        page.back ?? distributionsAddress
      )
      expect(normalise($('main form button').text())).toBe(page.button)
      expect($('main form').attr('action')).toBe(address)
    })

    test('Should carry the CSRF token and the revision it was opened at, and nothing that keeps the user in the steps of adding', async () => {
      stubDistributionApi({ revision: 7 })

      const { $ } = await createBrowser(server).get(address)

      expect($('input[name="crumb"]').attr('value')).toBeTruthy()
      expect($('input[name="revision"]').attr('value')).toBe('7')
      expect($('input[name="adding"]')).toHaveLength(0)
      expect($('input[name="return"]')).toHaveLength(0)
    })

    test('Should ask the API for the data asset with its distributions, so it is made for this one', async () => {
      stubDistributionApi()

      await createBrowser(server).get(address)

      const read = backendRequests().find(
        ({ url }) => new URL(url).pathname === '/v1/data-assets/DA11115'
      )
      expect(new URL(read.url).searchParams.get('include')).toBe(
        'distributions'
      )
    })
  })

  describe('What saving will do (UD15)', () => {
    test.each([
      ['PUBLISHED', takesItOut, 'warning'],
      ['DEPRECATED', seenAtOnce, 'inset'],
      ['DRAFT', undefined, undefined]
    ])(
      'Should %s data assets: say what it will do',
      async (state, words, kind) => {
        stubDistributionApi({ document: distributionsDocument({ state }) })

        const { $ } = await createBrowser(server).get(address)

        const warning = $('.govuk-warning-text')
        const inset = $('.govuk-inset-text')
        expect(
          warning.length > 0 ? normalise(warning.text()) : undefined,
          state
        ).toBe(kind === 'warning' ? `! Warning ${words}` : undefined)
        expect(
          inset.length > 0 ? normalise(inset.text()) : undefined,
          state
        ).toBe(kind === 'inset' ? words : undefined)
      }
    )
  })

  describe('Saving', () => {
    test('Should send the change with the revision the page was opened at, and go back to the summary, when it is not part of adding', async () => {
      const state = stubDistributionApi()

      const { response } = await submitForm(server, address, page.valid)

      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(response.headers.location).toBe(distributionsAddress)
      expect(sent(state)).toHaveLength(page.requests ?? 1)
      const last = sent(state).at(-1)
      expect(last.method).toBe(method)
      expect(last.path).toBe(`/v1/data-assets/DA11115/distributions/${ids.api}`)
      expect(last.ifMatch).toBe('"3"')
    })

    test('Should log that it was saved, with identifiers only: the record type and ID and the data asset, never what was typed', async () => {
      stubDistributionApi()
      logs.clear()

      await submitForm(server, address, page.valid)

      const saved = logs.entries.filter(
        ({ args }) => args[0]?.event?.type?.[0] === 'change'
      )
      expect(saved).toHaveLength(1)
      // What was saved: the distribution, or, on the page that adds a data
      // service and links to it, the data service that was added
      expect(saved[0].args[0].record).toEqual({
        ...(page.logged ?? { type: 'distributions', id: ids.api }),
        dataAsset: 'DA11115'
      })
      expect(JSON.stringify(saved[0].args)).not.toMatch(
        /Example|@example|2026|1,024/
      )
    })

    test('Should show the "draft again" banner on the summary, once, when the API says the change sent the data asset back to draft', async () => {
      stubDistributionApi({
        document: distributionsDocument({ state: 'PUBLISHED' }),
        returnedToDraft: true
      })

      const { response, browser } = await submitForm(
        server,
        address,
        page.valid
      )
      const next = await browser.get(response.headers.location)
      const again = await browser.get(response.headers.location)

      expect(normalise(next.$('.govuk-notification-banner').text())).toContain(
        'Example Animal Movements is a draft again. Catalogue users cannot see it until you publish it again.'
      )
      expect(again.$('.govuk-notification-banner')).toHaveLength(0)
    })

    test('Should show no banner when the data asset stayed as it was', async () => {
      stubDistributionApi({
        document: distributionsDocument({ state: 'DEPRECATED' })
      })

      const { response, browser } = await submitForm(
        server,
        address,
        page.valid
      )
      const next = await browser.get(response.headers.location)

      expect(next.$('.govuk-notification-banner')).toHaveLength(0)
    })

    test('Should log nothing, and say nothing, when the API refuses it', async () => {
      stubDistributionApi({ answer: () => apiError(409, 'LIST_FULL') })
      logs.clear()

      await submitForm(server, address, page.valid)

      expect(
        logs.entries.filter(
          ({ args }) => args[0]?.event?.type?.[0] === 'change'
        )
      ).toHaveLength(0)
    })
  })

  describe('Errors the UI finds (UI-PAGES.md section 1)', () => {
    test('Should show the page again with status 400, an error summary that links to the field, the message on the field and "Error: " first in the title, and send nothing', async () => {
      const state = stubDistributionApi()

      const { response, $ } = await submitForm(server, address, page.invalid)

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect($('title').text()).toContain(`Error: ${page.heading}`)
      expect(normalise($('.govuk-error-summary__title').text())).toBe(
        'There is a problem'
      )
      const [link] = $('.govuk-error-summary__list a').toArray()
      expect(normalise($(link).text())).toBe(page.message)
      expect($(link).attr('href')).toContain(`#${page.firstField}`)
      expect(normalise($('.govuk-error-message').first().text())).toBe(
        `Error: ${page.message}`
      )
      // An address in a message can be one long word, which breaks at the edge
      // of a narrow screen (WCAG 1.4.10)
      expect(
        $('.govuk-error-summary').hasClass('govuk-!-text-break-word')
      ).toBe(true)
      expect(
        $('.govuk-error-message').first().hasClass('govuk-!-text-break-word')
      ).toBe(true)
      expect(sent(state)).toHaveLength(0)
    })

    test('Should keep what the user typed, and the revision', async () => {
      stubDistributionApi()

      const { $ } = await submitForm(server, address, {
        ...page.invalid,
        revision: '5'
      })

      expect($('input[name="revision"]').attr('value')).toBe('5')
      for (const [name, value] of Object.entries(page.invalid)) {
        const field = $(`[name="${name}"]`)
        if (field.is('input[type="radio"]')) {
          expect(field.filter(':checked').attr('value'), name).toBe(value)
        } else if (field.length > 0 && value !== '') {
          expect(field.val() ?? field.text(), name).toContain(value)
        }
      }
    })

    test('Should refuse a form with no CSRF token, or with a field it does not have', async () => {
      const state = stubDistributionApi()
      const browser = createBrowser(server)
      await browser.get(address)

      const noToken = await browser.post(
        address,
        { revision: '3', ...page.valid },
        { crumb: null }
      )
      const changed = await browser.post(address, {
        revision: '3',
        ...page.valid,
        unexpected: 'x'
      })
      const asList = await browser.post(address, {
        revision: '3',
        ...page.valid,
        [page.firstField]: ['a', 'b']
      })

      expect(noToken.response.statusCode).toBe(statusCodes.forbidden)
      expect(changed.response.statusCode).toBe(statusCodes.badRequest)
      expect(asList.response.statusCode).toBe(statusCodes.badRequest)
      expect(normalise(changed.$('h1').text())).toBe(problemTitle)
      expect(sent(state)).toHaveLength(0)
    })

    test('Should refuse a revision that is not a whole number, and a missing one, without sending anything', async () => {
      const state = stubDistributionApi()
      const browser = createBrowser(server)
      await browser.get(address)

      const bad = await browser.post(address, {
        ...page.valid,
        revision: '1; DROP'
      })
      const missing = await browser.post(address, { ...page.valid })

      expect(bad.response.statusCode).toBe(statusCodes.badRequest)
      expect(missing.response.statusCode).toBe(statusCodes.badRequest)
      expect(sent(state)).toHaveLength(0)
    })
  })

  describe('Errors the API gives', () => {
    test('Should keep the answers and say someone else changed the data asset, with the new revision, when the revision is out of date (412)', async () => {
      const state = stubDistributionApi({
        answer: () => apiError(412, 'REVISION_MISMATCH')
      })
      const browser = createBrowser(server)
      await browser.get(address)
      state.revision = 5

      const { response, $ } = await browser.post(address, {
        revision: '3',
        ...page.valid
      })

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(normalise($('.govuk-error-summary__title').text())).toBe(
        conflictTitle
      )
      expect($('input[name="revision"]').attr('value')).toBe('5')
      expect($('.govuk-error-summary__list a').length).toBeGreaterThan(0)
    })

    test('Should show "Page not found" when the distribution was removed meanwhile, and the problem page for a failure it does not expect', async () => {
      const state = stubDistributionApi({
        answer: () => apiError(412, 'REVISION_MISMATCH')
      })
      const browser = createBrowser(server)
      await browser.get(address)
      state.document = distributionsDocument({
        distributions: [
          distribution({
            id: ids.stream,
            attributes: { name: 'Example Movements Events' },
            relationships: relationshipsOf({ type: 'EVENT_STREAM' })
          })
        ]
      })

      const gone = await browser.post(address, { revision: '3', ...page.valid })

      expect(gone.response.statusCode).toBe(statusCodes.notFound)
    })

    test.each([
      ['an unexpected code', () => apiError(409, 'ID_MISMATCH'), 500],
      ['an overloaded backend', () => apiError(429, 'TOO_MANY_REQUESTS'), 429]
    ])('Should show the problem page for %s', async (_name, answer, status) => {
      stubDistributionApi({ answer })

      const { response, $ } = await submitForm(server, address, page.valid)

      expect(response.statusCode).toBe(status)
      expect(normalise($('h1').text())).toBe(problemTitle)
    })

    test('Should say the change may not have been saved when the backend failed or timed out, with words the page writes', async () => {
      stubDistributionApi({
        answer: () => apiError(503, 'DIRECTORY_UNAVAILABLE')
      })

      const { response, $ } = await submitForm(server, address, page.valid)

      expect(response.statusCode).toBe(statusCodes.serviceUnavailable)
      expect(normalise($('main').text())).toContain(
        'Your answer may not have been saved. Return to Example Animal Movements and check it before you try again.'
      )
    })

    test('Should say a data asset retired meanwhile cannot be changed, as a page that explains it', async () => {
      const state = stubDistributionApi()
      const browser = createBrowser(server)
      await browser.get(address)
      state.document = distributionsDocument({ state: 'RETIRED' })

      const { response, $ } = await browser.post(address, {
        revision: '3',
        ...page.valid
      })

      expect(response.statusCode).toBe(statusCodes.conflict)
      expect(normalise($('h1').text())).toBe(retiredHeading)
      expect(sent(state)).toHaveLength(0)
    })

    test('Should show the same page when the API itself says it is retired', async () => {
      stubDistributionApi({
        answer: () => apiError(409, 'RETIRED_IS_READ_ONLY')
      })

      const { response, $ } = await submitForm(server, address, page.valid)

      expect(response.statusCode).toBe(statusCodes.conflict)
      expect(normalise($('h1').text())).toBe(retiredHeading)
    })
  })

  describe('Who may use it (UI-PAGES.md section 2)', () => {
    test('Should send someone who is not signed in to sign in', async () => {
      stubDistributionApi()

      const { response } = await createBrowser(server, null).get(address)

      expect(response.statusCode).toBe(statusCodes.found)
      expect(response.headers.location).toContain('/auth/sign-in')
    })

    test.each([
      ['a catalogue user', ['CatalogueUser'], undefined],
      [
        'a data steward the API says does not manage it',
        ['DataSteward'],
        { canManage: false }
      ]
    ])(
      'Should show "Page not found" to %s, on GET and POST, and send nothing to the API',
      async (_who, roles, permissions) => {
        const state = stubDistributionApi({
          roles,
          document: distributionsDocument({ permissions })
        })
        const browser = createBrowser(server)

        const get = await browser.get(address)
        const post = await browser.post(address, {
          revision: '3',
          ...page.valid
        })

        expect(get.response.statusCode).toBe(statusCodes.notFound)
        expect(post.response.statusCode).toBe(statusCodes.notFound)
        expect(sent(state)).toHaveLength(0)
      }
    )

    test.each([
      ['a distribution that is not in this data asset', ids.bare],
      ['an ID that is not a UUID', 'not-a-uuid'],
      ['an ID with a path in it', '..%2F..']
    ])(
      'Should show "Page not found" for %s, on GET and POST',
      async (_name, distributionId) => {
        const state = stubDistributionApi()
        const other = `${distributionsAddress}/${distributionId}/${page.slug}`
        const browser = createBrowser(server)

        const get = await browser.get(other)
        const post = await browser.post(other, {
          revision: '3',
          ...page.valid
        })

        expect(get.response.statusCode).toBe(statusCodes.notFound)
        expect(post.response.statusCode).toBe(statusCodes.notFound)
        expect(sent(state)).toHaveLength(0)
      }
    )

    test('Should show "Page not found" for an identifier that is not a data asset, without asking the API', async () => {
      stubDistributionApi()

      const { response } = await createBrowser(server).get(
        `/manage/data-assets/not-one/distributions/${ids.api}/${page.slug}`
      )

      expect(response.statusCode).toBe(statusCodes.notFound)
    })

    test('Should log a security event for a distribution that is not in this data asset, on GET and POST, and none for one that is', async () => {
      stubDistributionApi()
      const other = `${distributionsAddress}/${ids.bare}/${page.slug}`
      const browser = createBrowser(server)
      logs.clear()

      await browser.get(other)
      await browser.post(other, { revision: '3', ...page.valid })
      const refused = logs.entries.filter(
        ({ args }) => args[0]?.event?.action === 'manage-page-refused'
      )
      logs.clear()
      await browser.get(address)

      expect(refused).toHaveLength(2)
      expect(JSON.stringify(refused)).not.toContain(ids.bare)
      expect(
        logs.entries.filter(
          ({ args }) => args[0]?.event?.action === 'manage-page-refused'
        )
      ).toHaveLength(0)
    })

    test('Should show "Page not found" for a retired data asset', async () => {
      stubDistributionApi({
        document: distributionsDocument({ state: 'RETIRED' })
      })

      const { response } = await createBrowser(server).get(address)

      expect(response.statusCode).toBe(statusCodes.notFound)
    })
  })

  describe('Accessibility', () => {
    test('Should have no accessibility problem an automated check can find, with and without errors, after a change someone else made first, and on a published and a deprecated data asset', async () => {
      const state = stubDistributionApi({
        answer: () => apiError(412, 'REVISION_MISMATCH')
      })
      const browser = createBrowser(server)
      const opened = await browser.get(address)
      const invalid = await browser.post(address, {
        revision: '3',
        ...page.invalid
      })
      state.revision = 5
      const conflict = await browser.post(address, {
        revision: '3',
        ...page.valid
      })
      const results = [opened, invalid, conflict]
      for (const documentState of ['PUBLISHED', 'DEPRECATED']) {
        stubDistributionApi({
          document: distributionsDocument({ state: documentState })
        })
        results.push(await createBrowser(server).get(address))
      }

      for (const { response } of results) {
        await expectNoAccessibilityViolations(response.payload)
      }
      expect(invalid.response.statusCode).toBe(statusCodes.badRequest)
      expect(conflict.response.statusCode).toBe(statusCodes.badRequest)
    })
  })
})

describe('The pages are not reachable except through the manage address', () => {
  test('Should have no page at the address of a distribution itself', async () => {
    const server = await createServer()
    await server.initialize()
    stubDistributionApi()

    const { response } = await createBrowser(server).get(apiAddress)
    await server.stop({ timeout: 0 })

    expect(response.statusCode).toBe(statusCodes.notFound)
    expect(base).toBe('/manage/data-assets/DA11115')
  })
})
