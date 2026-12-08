import { statusCodes } from '#/server/common/constants/status-codes.js'
import { clearReferenceDataCache } from '#/server/common/helpers/catalogue-api/reference-data.js'
import { createServer } from '#/server/server.js'
import { normalise } from '#/test-helpers/admin.js'
import { createBrowser } from '#/test-helpers/browser.js'
import { markBuilt } from '#/test-helpers/manage-data-asset.js'
import {
  bareDistribution,
  distribution,
  distributionsAddress,
  distributionsDocument,
  ids,
  relationshipsOf,
  stubDistributionApi
} from '#/test-helpers/distributions.js'

/**
 * Adding a distribution takes several pages (UI-PAGES.md sections 1 and 5.7,
 * S18 to S24): it is saved after its name, then each page updates it and goes
 * on to the next, with a back link to the page before, and after the last the
 * user is back at the distributions. A user who comes from "Check before you
 * publish" goes back there at the end.
 */

const created = `${distributionsAddress}/${ids.created}`
const adding = '?adding=yes'
const summary = distributionsAddress
const publish = '/manage/data-assets/DA11115/publish'
const draftAgain =
  'Example Animal Movements is a draft again. Catalogue users cannot see it until you publish it again.'

/** What a user answers on each page, in the order they are asked */
const steps = [
  { slug: 'type', fields: { distributionType: 'API' } },
  { slug: 'access-method', fields: { accessMethod: 'REST_API' } },
  { slug: 'format', fields: { distributionFormat: 'JSON' } },
  { slug: 'authentication', fields: { authenticationMethod: 'OAUTH2' } },
  { slug: 'licence', fields: { licence: 'OGL' } },
  {
    slug: 'addresses',
    fields: {
      accessReference: 'https://api.example.gov.uk',
      downloadReference: ''
    }
  },
  { slug: 'data-service', fields: { dataService: ids.service } },
  {
    slug: 'version-and-size',
    fields: { versionNumber: '1.0', byteSizeQuantity: '' }
  }
]

describe('Adding a distribution takes several pages (UI-PAGES.md section 5.7)', () => {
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

  /** The data asset as it is once the new distribution has been saved */
  function withCreated(state) {
    state.document = distributionsDocument({
      distributions: [
        distribution({
          id: ids.api,
          attributes: { name: 'Example Movements API' },
          relationships: relationshipsOf()
        }),
        { ...bareDistribution(), id: ids.created }
      ]
    })
  }

  const changes = (state) =>
    state.requests.filter(({ method }) => method !== 'GET')

  test('Should save the distribution after its name, then go on from page to page, each with a back link to the page before, to the distributions', async () => {
    const state = stubDistributionApi({ returnedToDraft: true })
    const browser = createBrowser(server)
    const opened = await browser.get(`${distributionsAddress}/add`)
    const added = await browser.post(`${distributionsAddress}/add`, {
      revision: '3',
      name: 'Example Feed',
      description: ''
    })
    withCreated(state)

    expect(opened.$('.govuk-back-link').attr('href')).toBe(summary)
    expect(added.response.headers.location).toBe(`${created}/type${adding}`)

    let previous = `${created}/name${adding}`
    for (const [index, { slug, fields }] of steps.entries()) {
      const page = await browser.get(`${created}/${slug}${adding}`)
      expect(page.response.statusCode, slug).toBe(statusCodes.ok)
      expect(page.$('.govuk-back-link').attr('href'), slug).toBe(previous)
      expect(page.$('input[name="adding"]').attr('value'), slug).toBe('yes')
      expect(page.$('main form').attr('action'), slug).toBe(
        `${created}/${slug}`
      )

      const saved = await browser.post(`${created}/${slug}`, {
        revision: '3',
        adding: 'yes',
        ...fields
      })
      const next = steps[index + 1]
      expect(saved.response.statusCode, slug).toBe(statusCodes.seeOther)
      expect(saved.response.headers.location, slug).toBe(
        next ? `${created}/${next.slug}${adding}` : summary
      )
      previous = `${created}/${slug}${adding}`
    }

    expect(
      changes(state).map(
        ({ method, path }) => `${method} ${path.split('/').at(-1)}`
      )
    ).toEqual([
      'POST distributions',
      ...steps.map(() => `PATCH ${ids.created}`)
    ])
  })

  test('Should show the "draft again" banner once at the end, when adding sent a published data asset back to draft', async () => {
    const state = stubDistributionApi({
      document: distributionsDocument({ state: 'PUBLISHED' }),
      returnedToDraft: true
    })
    const browser = createBrowser(server)
    await browser.get(`${distributionsAddress}/add`)
    await browser.post(`${distributionsAddress}/add`, {
      revision: '3',
      name: 'Example Feed'
    })
    withCreated(state)
    for (const { slug, fields } of steps) {
      await browser.post(`${created}/${slug}`, {
        revision: '3',
        adding: 'yes',
        ...fields
      })
    }

    const end = await browser.get(summary)
    const again = await browser.get(summary)

    expect(normalise(end.$('.govuk-notification-banner__content').text())).toBe(
      draftAgain
    )
    expect(again.$('.govuk-notification-banner')).toHaveLength(0)
  })

  test('Should go to the page that adds a data service from the question about it, and back to the steps after it, whose back link is that question', async () => {
    const state = stubDistributionApi()
    withCreated(state)
    const browser = createBrowser(server)
    await browser.get(`${created}/data-service${adding}`)

    const chosen = await browser.post(`${created}/data-service`, {
      revision: '3',
      adding: 'yes',
      dataService: 'new'
    })
    const page = await browser.get(chosen.response.headers.location)
    const saved = await browser.post(`${created}/add-data-service`, {
      revision: '3',
      adding: 'yes',
      titleName: 'Example New Service',
      endpointReference: 'https://new.example.gov.uk'
    })

    expect(chosen.response.headers.location).toBe(
      `${created}/add-data-service${adding}`
    )
    expect(page.$('.govuk-back-link').attr('href')).toBe(
      `${created}/data-service${adding}`
    )
    expect(saved.response.headers.location).toBe(
      `${created}/version-and-size${adding}`
    )
  })

  test('Should give the page that names the distribution a back link to the distributions, even while adding, because nothing is before it', async () => {
    const state = stubDistributionApi()
    withCreated(state)

    const { $ } = await createBrowser(server).get(`${created}/name${adding}`)

    expect($('.govuk-back-link').attr('href')).toBe(summary)
  })

  test('Should lead on from the name to the first question while adding, and back to the distributions when it is only changed', async () => {
    const state = stubDistributionApi()
    withCreated(state)
    const browser = createBrowser(server)
    await browser.get(`${created}/name`)

    const whileAdding = await browser.post(`${created}/name`, {
      revision: '3',
      adding: 'yes',
      name: 'Example Feed'
    })
    const changed = await browser.post(`${created}/name`, {
      revision: '3',
      name: 'Example Feed'
    })

    expect(whileAdding.response.headers.location).toBe(
      `${created}/type${adding}`
    )
    expect(changed.response.headers.location).toBe(summary)
  })

  describe('When the user came from "Check before you publish"', () => {
    let restore

    beforeEach(() => {
      restore = markBuilt('publish')
    })

    afterEach(() => {
      restore()
    })

    test('Should go back there from a question changed on its own, and keep the user there through the rest', async () => {
      stubDistributionApi()
      const browser = createBrowser(server)

      const opened = await browser.get(
        `${distributionsAddress}/${ids.api}/type?return=publish`
      )
      const saved = await browser.post(
        `${distributionsAddress}/${ids.api}/type`,
        {
          revision: '3',
          return: 'publish',
          distributionType: 'API'
        }
      )

      expect(opened.$('.govuk-back-link').attr('href')).toBe(publish)
      expect(opened.$('input[name="return"]').attr('value')).toBe('publish')
      expect(saved.response.headers.location).toBe(publish)
    })

    test('Should carry it through the steps of adding, and go back there after the last', async () => {
      const state = stubDistributionApi()
      const browser = createBrowser(server)
      await browser.get(`${distributionsAddress}/add?return=publish`)
      const added = await browser.post(`${distributionsAddress}/add`, {
        revision: '3',
        return: 'publish',
        name: 'Example Feed'
      })
      withCreated(state)

      const type = await browser.get(added.response.headers.location)
      const last = await browser.post(`${created}/version-and-size`, {
        revision: '3',
        return: 'publish',
        adding: 'yes',
        versionNumber: '',
        byteSizeQuantity: ''
      })
      const middle = await browser.post(`${created}/type`, {
        revision: '3',
        return: 'publish',
        adding: 'yes',
        distributionType: 'API'
      })

      expect(added.response.headers.location).toBe(
        `${created}/type?adding=yes&return=publish`
      )
      expect(type.$('.govuk-back-link').attr('href')).toBe(
        `${created}/name?adding=yes&return=publish`
      )
      expect(middle.response.headers.location).toBe(
        `${created}/access-method?adding=yes&return=publish`
      )
      expect(last.response.headers.location).toBe(publish)
    })

    test('Should keep it when going to add a data service', async () => {
      const state = stubDistributionApi()
      withCreated(state)
      const browser = createBrowser(server)
      await browser.get(`${created}/data-service?return=publish`)

      const { response } = await browser.post(`${created}/data-service`, {
        revision: '3',
        return: 'publish',
        dataService: 'new'
      })

      expect(response.headers.location).toBe(
        `${created}/add-data-service?return=publish`
      )
    })
  })

  describe('What the address and the form may say', () => {
    test.each([
      ['an "adding" that is not "yes"', '?adding=no'],
      ['a "return" that is not "publish"', '?return=https://example.com'],
      ['a parameter nobody asked for', '?x=1']
    ])('Should show "Page not found" for %s', async (_name, query) => {
      stubDistributionApi()

      const { response } = await createBrowser(server).get(
        `${created}/type${query}`
      )

      expect(response.statusCode).toBe(statusCodes.notFound)
    })

    test('Should refuse a form that says "adding" something other than "yes"', async () => {
      const state = stubDistributionApi()
      withCreated(state)
      const browser = createBrowser(server)
      await browser.get(`${created}/type`)

      const { response } = await browser.post(`${created}/type`, {
        revision: '3',
        adding: 'no',
        distributionType: 'API'
      })

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(changes(state)).toHaveLength(0)
    })

    test('Should ignore "adding" on a page that is not a step, and not carry it', async () => {
      stubDistributionApi()

      const { response, $ } = await createBrowser(server).get(
        `${distributionsAddress}/${ids.api}/remove${adding}`
      )

      expect(response.statusCode).toBe(statusCodes.ok)
      expect($('input[name="adding"]')).toHaveLength(0)
      expect($('.govuk-back-link').attr('href')).toBe(summary)
    })

    test('Should refuse a form for a page that is not a step that says "adding"', async () => {
      const state = stubDistributionApi()
      const browser = createBrowser(server)
      await browser.get(`${distributionsAddress}/${ids.api}/remove`)

      const { response } = await browser.post(
        `${distributionsAddress}/${ids.api}/remove`,
        { revision: '3', adding: 'yes', confirm: 'yes' }
      )

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(changes(state)).toHaveLength(0)
    })
  })
})
