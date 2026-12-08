import { vi } from 'vitest'
import * as cheerio from 'cheerio'

import { config } from '#/config/config.js'
import { statusCodes } from '#/server/common/constants/status-codes.js'
import { createServer } from '#/server/server.js'
import { stubBackend } from '#/test-helpers/catalogue-api.js'

const hour = 60 * 60 * 1000
const signedIn = {
  strategy: 'session',
  credentials: {
    id: '11111111-1111-1111-1111-111111111111',
    displayName: 'Test User',
    accessToken: 'fake-access-token'
  }
}
const signInStateCookieName = 'hapi-auth-oidc'
const crumbCookieName = 'crumb'

function normalise(text) {
  return text.replace(/\s+/g, ' ').trim()
}

function readCookieTable($) {
  return $('.govuk-table tbody tr')
    .map((_index, row) => [
      $(row)
        .children()
        .map((_cellIndex, cell) => normalise($(cell).text()))
        .get()
    ])
    .get()
}

describe('Cookies page', () => {
  beforeEach(() => {
    stubBackend()
  })

  let server

  beforeAll(async () => {
    server = await createServer()
    await server.initialize()
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  async function loadCookiesPage(auth) {
    const response = await server.inject({
      method: 'GET',
      url: '/cookies',
      auth
    })
    return { response, $: cheerio.load(response.payload) }
  }

  test('Should be open to someone who has not signed in', async () => {
    const { response } = await loadCookiesPage()

    expect(response.statusCode).toBe(statusCodes.ok)
    expect(response.request.response.source.template).toBe('cookies/policy')
  })

  test('Should still show a signed-in user the Sign out link', async () => {
    const { $ } = await loadCookiesPage(signedIn)

    expect($('.govuk-service-navigation').text()).toContain('Sign out')
  })

  test('Should have the page title, and "Cookies" as its only heading 1', async () => {
    const { $ } = await loadCookiesPage()

    expect(normalise($('title').text())).toBe(
      'Cookies – Livestock Data Catalogue'
    )
    expect($('h1')).toHaveLength(1)
    expect(normalise($('h1').text())).toBe('Cookies')
  })

  test('Should say the service uses essential cookies only, and sets them itself', async () => {
    const { $ } = await loadCookiesPage()
    const content = normalise($('main').text())

    expect(content).toContain(
      'We use essential cookies to make this service work'
    )
    expect(content).toContain('We do not use analytics cookies')
    expect(content).toContain('We do not use cookies from other organisations')
    expect($('main form')).toHaveLength(0)
    expect($('main input')).toHaveLength(0)
    expect(content).not.toMatch(/google/i)
  })

  test('Should list the session, sign-in state, session store and CSRF cookies in a table with a caption', async () => {
    const { $ } = await loadCookiesPage()
    const headings = $('.govuk-table thead th')
      .map((_index, heading) => normalise($(heading).text()))
      .get()
    const names = readCookieTable($).map(([name]) => name)

    expect($('.govuk-table')).toHaveLength(1)
    expect(normalise($('.govuk-table caption').text())).toBe(
      'Essential cookies we use'
    )
    expect(headings).toEqual(['Name', 'Purpose', 'Expires'])
    expect(names).toEqual([
      config.get('auth.sessionCookieName'),
      config.get('session.cache.name'),
      signInStateCookieName,
      crumbCookieName
    ])
  })

  test('Should name each cookie in a row header, so a long name wraps on a small screen', async () => {
    const { $ } = await loadCookiesPage()
    const nameCells = $('.govuk-table tbody tr th')

    expect(nameCells).toHaveLength(4)
    expect(nameCells.attr('scope')).toBe('row')
    expect(nameCells.hasClass('govuk-!-text-break-word')).toBe(true)
  })

  test('Should let every cell of the table break a long word anywhere, so the table fits a 320 px screen (WCAG 1.4.10)', async () => {
    const { $ } = await loadCookiesPage()
    const cells = $('.govuk-table tbody tr').children()

    expect(cells).toHaveLength(12)
    cells.each((_index, cell) => {
      expect($(cell).hasClass('app-break-anywhere')).toBe(true)
    })
  })

  test('Should list every cookie the server registers, and no other', async () => {
    const { $ } = await loadCookiesPage()
    const listed = readCookieTable($).map(([name]) => name)

    expect(Object.keys(server.states.cookies).sort()).toEqual(listed.sort())
  })

  test.each([
    [config.get('auth.sessionCookieName')],
    [config.get('session.cache.name')],
    [signInStateCookieName],
    [crumbCookieName]
  ])('Should only list %s, a cookie this service really sets', (name) => {
    expect(server.states.cookies[name]).toBeDefined()
  })

  test('Should give each cookie the expiry the service sets, from the configured times', async () => {
    const { $ } = await loadCookiesPage()
    const expiries = Object.fromEntries(
      readCookieTable($).map(([name, , expires]) => [name, expires])
    )
    const cookieTtl = config.get('session.cookie.ttl')
    const authCookie =
      server.states.cookies[config.get('auth.sessionCookieName')]
    const storeCookie = server.states.cookies[config.get('session.cache.name')]

    expect(cookieTtl).toBe(4 * hour)
    expect(authCookie.ttl).toBe(cookieTtl)
    expect(storeCookie.ttl).toBe(cookieTtl)
    expect(server.states.cookies[signInStateCookieName].ttl).toBe(
      10 * 60 * 1000
    )
    expect(server.states.cookies[crumbCookieName].ttl).toBeNull()
    expect(expiries).toEqual({
      [config.get('auth.sessionCookieName')]:
        '4 hours after you last use the service, or 21 hours after you sign in, whichever comes first',
      [config.get('session.cache.name')]: '4 hours',
      [signInStateCookieName]: '10 minutes, or when you have signed in',
      [crumbCookieName]: 'When you close your browser'
    })
  })

  test('Should say how long the page you asked for is kept while you sign in', async () => {
    const { $ } = await loadCookiesPage()
    const storeRow = readCookieTable($).find(
      ([name]) => name === config.get('session.cache.name')
    )

    expect(storeRow[1]).toContain(
      'remembers the page you asked for while you sign in (we delete it after 10 minutes, or when you have signed in) and which links your role lets you see (we check again after 5 minutes)'
    )
  })

  test('Should follow the session cookie time when it is changed, so the page cannot go out of date', async () => {
    const realGet = config.get.bind(config)
    vi.spyOn(config, 'get').mockImplementation((key) =>
      key === 'session.cookie.ttl' ? 90 * 60 * 1000 : realGet(key)
    )

    const { $ } = await loadCookiesPage()
    const expiries = readCookieTable($).map(([, , expires]) => expires)

    expect(expiries[0]).toBe(
      '90 minutes after you last use the service, or 21 hours after you sign in, whichever comes first'
    )
    expect(expiries[1]).toBe('90 minutes')
  })

  test('Should follow the absolute session limit and the sign-in state time when they are changed', async () => {
    const realGet = config.get.bind(config)
    vi.spyOn(config, 'get').mockImplementation((key) => {
      const overrides = {
        'session.absoluteTtl': 8 * hour,
        'auth.stateTtl': 5 * 60 * 1000
      }
      return key in overrides ? overrides[key] : realGet(key)
    })

    const { $ } = await loadCookiesPage()
    const expiries = readCookieTable($).map(([, , expires]) => expires)

    expect(expiries[0]).toContain('or 8 hours after you sign in')
    expect(expiries[2]).toBe('5 minutes, or when you have signed in')
  })

  test('Should describe the crumb cookie as the service sets it: a session cookie', async () => {
    const { $, response } = await loadCookiesPage()
    const crumbRow = readCookieTable($).find(
      ([name]) => name === crumbCookieName
    )
    const crumbCookie = [response.headers['set-cookie']]
      .flat()
      .find((cookie) => cookie?.startsWith('crumb='))

    expect(crumbCookie).toBeDefined()
    expect(crumbCookie).not.toMatch(/expires=|max-age=/i)
    expect(crumbRow).toEqual([
      crumbCookieName,
      'Protects forms from cross-site request forgery',
      'When you close your browser'
    ])
  })

  test('Should not set a cookie consent cookie', async () => {
    const { response } = await loadCookiesPage()
    const setCookie = [response.headers['set-cookie']].flat().filter(Boolean)

    expect(setCookie.some((cookie) => cookie.includes('_policy'))).toBe(false)
  })

  test('Should not accept cookie preferences any more (the POST route is gone)', async () => {
    const getResponse = await server.inject({ method: 'GET', url: '/cookies' })
    const crumbCookie = [getResponse.headers['set-cookie']]
      .flat()
      .filter(Boolean)
      .map((cookie) => cookie.split(';')[0])
      .join('; ')

    const response = await server.inject({
      method: 'POST',
      url: '/cookies',
      headers: { cookie: crumbCookie },
      payload: { analytics: true }
    })

    expect(response.statusCode).toBe(statusCodes.notFound)
    expect(response.headers['set-cookie']).toBeUndefined()
  })
})
