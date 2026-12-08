import * as cheerio from 'cheerio'

import { config } from '#/config/config.js'
import { statusCodes } from '#/server/common/constants/status-codes.js'
import { createServer } from '#/server/server.js'

describe('Cookies page', () => {
  let server

  beforeAll(async () => {
    server = await createServer()
    await server.initialize()
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  test('Should be open to someone who has not signed in', async () => {
    const response = await server.inject({ method: 'GET', url: '/cookies' })

    expect(response.statusCode).toBe(statusCodes.ok)
    expect(response.request.response.source.template).toBe('cookies/policy')
  })

  test('Should have the page title and the service name', async () => {
    const response = await server.inject({ method: 'GET', url: '/cookies' })
    const $ = cheerio.load(response.payload)

    expect($('title').text()).toContain('Cookies')
    expect($('title').text()).toContain(config.get('serviceName'))
  })

  test('Should list the essential cookies, including the CSRF cookie', async () => {
    const response = await server.inject({ method: 'GET', url: '/cookies' })
    const $ = cheerio.load(response.payload)
    const essentialCookieNames = $('.govuk-table')
      .first()
      .find('tbody tr td:first-child')
      .map((_index, cell) => $(cell).text().trim())
      .get()

    expect($('.govuk-table')).toHaveLength(1)
    expect(essentialCookieNames).toEqual([
      config.get('auth.sessionCookieName'),
      config.get('session.cache.name'),
      'crumb',
      'hapi-auth-oidc'
    ])
  })

  test('Should describe the crumb cookie as the service sets it: a session cookie', async () => {
    const response = await server.inject({ method: 'GET', url: '/cookies' })
    const $ = cheerio.load(response.payload)
    const crumbRow = $('.govuk-table tbody tr')
      .filter((_index, row) => $(row).find('td').first().text() === 'crumb')
      .find('td')
      .map((_index, cell) => $(cell).text().trim())
      .get()
    const crumbCookie = [response.headers['set-cookie']]
      .flat()
      .find((cookie) => cookie?.startsWith('crumb='))

    expect(crumbCookie).toBeDefined()
    expect(crumbCookie).not.toMatch(/expires=|max-age=/i)
    expect(crumbRow).toEqual([
      'crumb',
      'Protects forms from cross-site request forgery',
      'When you close your browser'
    ])
  })

  test('Should say there are no analytics cookies, with nothing to accept or reject', async () => {
    const response = await server.inject({ method: 'GET', url: '/cookies' })
    const $ = cheerio.load(response.payload)

    expect($('main').text()).toContain('We do not use analytics cookies')
    expect($('main form')).toHaveLength(0)
    expect($('main input')).toHaveLength(0)
    expect($('main').text()).not.toMatch(/google/i)
  })

  test('Should not set a cookie consent cookie', async () => {
    const response = await server.inject({ method: 'GET', url: '/cookies' })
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
