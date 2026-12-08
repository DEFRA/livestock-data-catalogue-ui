import { readFileSync } from 'node:fs'
import path from 'node:path'
import * as cheerio from 'cheerio'

import { config } from '#/config/config.js'
import { themeColour } from '#/config/nunjucks/context/theme-colour.js'
import { statusCodes } from '#/server/common/constants/status-codes.js'
import { createServer } from '#/server/server.js'
import { stubBackend } from '#/test-helpers/catalogue-api.js'
import { catalogueHandlers } from '#/test-helpers/catalogue-stubs.js'

const serviceDisplayName = 'Livestock Data Catalogue'
const root = config.get('root')
const defraAssets = path.join(root, 'src/client/assets')
const govukAssets = path.join(
  root,
  'node_modules/govuk-frontend/dist/govuk/assets'
)
const signedInUser = {
  id: '11111111-1111-1111-1111-111111111111',
  displayName: 'Test User',
  accessToken: 'fake-access-token'
}
const signedIn = { strategy: 'session', credentials: signedInUser }
// Pages anyone can open
const publicPages = [
  '/auth/signed-out',
  '/cookies',
  '/report-a-problem',
  '/accessibility-statement',
  '/privacy'
]
const iconFileNames = [
  'favicon.ico',
  'favicon.svg',
  'govuk-icon-180.png',
  'govuk-icon-192.png',
  'govuk-icon-512.png',
  'govuk-icon-mask.svg',
  'govuk-opengraph-image.png'
]

function normalise(text) {
  return text.replace(/\s+/g, ' ').trim()
}

function sameBytes(firstPath, secondPath) {
  return readFileSync(firstPath).equals(readFileSync(secondPath))
}

describe('The Defra page layout', () => {
  beforeEach(() => {
    stubBackend(catalogueHandlers())
  })

  let server

  beforeAll(async () => {
    server = await createServer()
    // A page with errors, which the forms built later will show
    server.route({
      method: 'GET',
      path: '/test-page-with-errors',
      options: { auth: false },
      handler: (_request, h) =>
        h.view('error/problem', {
          pageTitle: 'Enter a title',
          hasErrors: true
        })
    })
    await server.initialize()
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  async function load(url, auth) {
    const response = await server.inject({ method: 'GET', url, auth })
    return { response, $: cheerio.load(response.payload) }
  }

  describe('The header', () => {
    test('Should be the Generic header with the Defra logo, not the GOV.UK header, crown logo or logotype', async () => {
      const { $, response } = await load('/', signedIn)

      expect(response.statusCode).toBe(statusCodes.ok)
      expect($('header .govuk-generic-header')).toHaveLength(1)
      expect($('.govuk-header')).toHaveLength(0)
      expect($('.govuk-header__logotype, .govuk-header__logo')).toHaveLength(0)
      expect(response.payload).not.toMatch(
        /govuk-crest|govuk-footer__crown|govuk-header__logotype|tudor/i
      )
      expect(response.payload).not.toContain('govuk-header')
      expect($('header svg, header [role="img"]')).toHaveLength(0)
    })

    test('Should show the Defra logo, which screen readers skip', async () => {
      const { $ } = await load('/', signedIn)
      const logo = $('.govuk-generic-header img')

      expect(logo).toHaveLength(1)
      expect(logo.attr('src')).toBe('/public/images/defra-logo.svg')
      expect(logo.attr('alt')).toBe('')
    })

    test('Should link to the home page with the service name in the colour of the brand, and the department for screen readers', async () => {
      const { $ } = await load('/auth/signed-out')
      const link = $('.govuk-generic-header a')

      expect(link.attr('href')).toBe('/')
      expect(
        normalise(link.find('.app-generic-header__service-name').text())
      ).toBe(serviceDisplayName)
      expect(normalise(link.find('.govuk-visually-hidden').text())).toBe(
        '(Department for Environment, Food and Rural Affairs)'
      )
    })

    test('Should have the skip link before the header', async () => {
      const { $ } = await load('/auth/signed-out')

      expect($('body').children('a.govuk-skip-link').attr('href')).toBe(
        '#main-content'
      )
      expect($('#main-content')).toHaveLength(1)
    })
  })

  describe('The service navigation', () => {
    test('Should have no links for someone who is not signed in, because they all need sign-in', async () => {
      const { $ } = await load('/auth/signed-out')

      expect($('.govuk-service-navigation')).toHaveLength(0)
    })

    test('Should have the links the stubbed data steward may use, and Sign out, for someone who is signed in, and no service name', async () => {
      const { $ } = await load('/', signedIn)
      const links = $('.govuk-service-navigation a')

      expect(
        links.map((_index, link) => normalise($(link).text())).get()
      ).toEqual(['Data assets', 'Your data assets', 'Sign out'])
      expect(links.last().attr('href')).toBe('/auth/sign-out')
      expect($('.govuk-service-navigation__service-name')).toHaveLength(0)
    })
  })

  describe('The phase banner', () => {
    test('Should say Alpha, with a feedback link, in the header', async () => {
      const { $ } = await load('/auth/signed-out')
      const banner = $('header .govuk-phase-banner')

      expect(banner).toHaveLength(1)
      expect(normalise(banner.find('.govuk-tag').text())).toBe('Alpha')
      expect(banner.find('a').attr('href')).toBe('/report-a-problem')
      expect(normalise(banner.find('a').text())).toBe('feedback')
    })

    test('Should not say the data is made up or that this is a prototype', async () => {
      const { $ } = await load('/auth/signed-out')

      expect($('header').text()).not.toMatch(/made[- ]up|prototype/i)
    })
  })

  describe('The footer', () => {
    test.each(publicPages)('Should be the same on %s', async (url) => {
      const { $ } = await load(url)
      const links = $('footer .app-footer a')

      expect(
        links
          .map((_index, link) => [
            [normalise($(link).text()), $(link).attr('href')]
          ])
          .get()
      ).toEqual([
        ['Report a problem', '/report-a-problem'],
        ['Accessibility statement', '/accessibility-statement'],
        ['Cookies', '/cookies'],
        ['Privacy', '/privacy'],
        [
          'Open Government Licence v3.0',
          'https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/'
        ]
      ])
    })

    test('Should be our own footer, not the GOV.UK footer', async () => {
      const { $, response } = await load('/', signedIn)

      expect($('.govuk-footer')).toHaveLength(0)
      expect(response.payload).not.toContain('govuk-footer')
      expect($('footer .app-footer')).toHaveLength(1)
    })

    test('Should keep its links announced as a list, which the list style removed', async () => {
      const { $ } = await load('/auth/signed-out')
      const list = $('footer .app-footer__list')

      expect(list.is('ul')).toBe(true)
      expect(list.attr('role')).toBe('list')
      expect(list.children('li')).toHaveLength(4)
    })

    test('Should have the Open Government Licence statement', async () => {
      const { $ } = await load('/auth/signed-out')

      expect(normalise($('.app-footer p').text())).toBe(
        'All content is available under the Open Government Licence v3.0, except where otherwise stated'
      )
      expect($('.app-footer a[rel="license"]')).toHaveLength(1)
    })
  })

  describe('Page titles', () => {
    test('Should be the page title, an en dash and the service name', async () => {
      const { $ } = await load('/auth/signed-out')

      expect(normalise($('head > title').text())).toBe(
        `You have signed out – ${serviceDisplayName}`
      )
    })

    test('Should be just the service name on the home page', async () => {
      const { $ } = await load('/', signedIn)

      expect(normalise($('head > title').text())).toBe(serviceDisplayName)
    })

    test('Should start with "Error: " when the page shows errors', async () => {
      const { $ } = await load('/test-page-with-errors')

      expect(normalise($('head > title').text())).toBe(
        `Error: Enter a title – ${serviceDisplayName}`
      )
    })

    test('Should not mention GOV.UK, or the machine name of the service', async () => {
      const { $ } = await load('/not-a-page')
      const title = normalise($('head > title').text())

      expect(title).toBe(`Page not found – ${serviceDisplayName}`)
      expect(title).not.toMatch(/gov\.uk|livestock-data-catalogue-ui/i)
    })
  })

  describe('Page content', () => {
    test('Should put the main content in the width container, two-thirds wide', async () => {
      const { $ } = await load('/', signedIn)

      expect(
        $('.govuk-width-container > main.govuk-main-wrapper')
      ).toHaveLength(1)
      expect(
        $('main .govuk-grid-column-two-thirds > h1.govuk-heading-xl')
      ).toHaveLength(1)
    })

    test('Should show the service name as the home page heading, with no placeholder caption', async () => {
      const { $ } = await load('/', signedIn)

      expect(normalise($('h1').text())).toBe(serviceDisplayName)
      expect(
        $('.govuk-caption-xl, .govuk-caption-l, .app-heading')
      ).toHaveLength(0)
      expect($('main').text()).not.toContain('livestock-data-catalogue-ui')
    })

    test('Should not have an About page', async () => {
      const response = await server.inject({
        method: 'GET',
        url: '/about',
        auth: signedIn
      })

      expect(response.statusCode).toBe(statusCodes.notFound)
    })

    test('Should declare English', async () => {
      const { $ } = await load('/auth/signed-out')

      expect($('html').attr('lang')).toBe('en')
    })
  })

  describe("Defra's icons, manifest and sharing image", () => {
    test('Should link Defra favicons and icons from the same file names as GOV.UK, never from GOV.UK Frontend', async () => {
      const { $, response } = await load('/auth/signed-out')
      const iconLinks = $(
        'link[rel~="icon"], link[rel="mask-icon"], link[rel="apple-touch-icon"], link[rel="manifest"]'
      )
        .map((_index, link) => `${$(link).attr('rel')} ${$(link).attr('href')}`)
        .get()

      expect(iconLinks).toEqual([
        'icon /public/images/favicon.ico',
        'icon /public/images/favicon.svg',
        'mask-icon /public/images/govuk-icon-mask.svg',
        'apple-touch-icon /public/images/govuk-icon-180.png',
        'manifest /public/manifest.json'
      ])
      expect(response.payload).not.toContain('node_modules')
      expect(response.payload).not.toContain('govuk-frontend/dist')
    })

    test.each(iconFileNames)(
      'Should have a Defra %s that is not the GOV.UK file',
      (fileName) => {
        const defraPath = path.join(defraAssets, 'images', fileName)
        const govukPath = path.join(govukAssets, 'images', fileName)

        expect(readFileSync(defraPath).length).toBeGreaterThan(0)
        expect(sameBytes(defraPath, govukPath)).toBe(false)
      }
    )

    test('Should have a manifest whose icons all exist, and which is not the GOV.UK manifest', () => {
      const manifest = JSON.parse(
        readFileSync(path.join(defraAssets, 'manifest.json'), 'utf8')
      )

      expect(
        sameBytes(
          path.join(defraAssets, 'manifest.json'),
          path.join(govukAssets, 'manifest.json')
        )
      ).toBe(false)
      expect(manifest.name).toBe(serviceDisplayName)
      for (const icon of manifest.icons) {
        expect(
          readFileSync(path.join(defraAssets, icon.src)).length,
          icon.src
        ).toBeGreaterThan(0)
      }
    })

    test("Should set the browser's theme colour to Defra's colour, not GOV.UK blue", async () => {
      const { $ } = await load('/auth/signed-out')

      expect($('meta[name="theme-color"]').attr('content')).toBe(themeColour)
      expect(themeColour).not.toBe('#1d70b8')
      expect($('link[rel="mask-icon"]').attr('color')).toBe(themeColour)
    })

    test('Should share an absolute address for the sharing image', async () => {
      const { $ } = await load('/auth/signed-out')

      expect($('meta[property="og:image"]').attr('content')).toBe(
        `${config.get('auth.externalBaseUrl')}/public/images/govuk-opengraph-image.png`
      )
    })
  })

  describe('Without sign-in', () => {
    test.each(publicPages)('Should open %s', async (url) => {
      const { response } = await load(url)

      expect(response.statusCode).toBe(statusCodes.ok)
    })
  })
})
