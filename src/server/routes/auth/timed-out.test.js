import * as cheerio from 'cheerio'

import { config } from '#/config/config.js'
import { createServer } from '#/server/server.js'
import { statusCodes } from '#/server/common/constants/status-codes.js'
import { expectNoAccessibilityViolations } from '#/test-helpers/axe.js'

const hour = 60 * 60 * 1000

function normalise(text) {
  return text.replace(/\s+/g, ' ').trim()
}

describe('The page shown when a session has ended', () => {
  let server

  beforeAll(async () => {
    server = await createServer()
    await server.initialize()
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  async function load(auth) {
    const response = await server.inject({
      method: 'GET',
      url: '/auth/timed-out',
      auth
    })
    return { response, $: cheerio.load(response.payload) }
  }

  test('opens without signing in, because the user has been signed out', async () => {
    const { response } = await load()

    expect(response.statusCode).toBe(statusCodes.ok)
    expect(response.headers['cache-control']).toBe('no-store')
  })

  test('has the title and heading "For your security, we signed you out"', async () => {
    const { $ } = await load()

    expect(normalise($('head > title').text())).toBe(
      'For your security, we signed you out – Livestock Data Catalogue'
    )
    expect($('h1')).toHaveLength(1)
    expect($('h1').hasClass('govuk-heading-xl')).toBe(true)
    expect(normalise($('h1').text())).toBe(
      'For your security, we signed you out'
    )
  })

  test('says why, from the configured limits', async () => {
    const { $ } = await load()

    expect(normalise($('main p.govuk-body').first().text())).toBe(
      'We sign you out if you do not use the service for 4 hours, and 21 hours after you sign in, however much you use it.'
    )
    expect(config.get('session.cookie.ttl')).toBe(4 * hour)
    expect(config.get('session.absoluteTtl')).toBe(21 * hour)
  })

  test('offers "Sign in", a button that goes to sign in', async () => {
    const { $ } = await load()
    const button = $('main a.govuk-button')

    expect(button).toHaveLength(1)
    expect(normalise(button.text())).toBe('Sign in')
    expect(button.attr('href')).toBe('/auth/sign-in')
    expect(button.attr('role')).toBe('button')
    expect($('main form')).toHaveLength(0)
  })

  test('says nothing about an answer that was not saved, because it is only shown after a session ends', async () => {
    const { $ } = await load()

    expect(normalise($('main').text())).not.toContain('did not save')
  })

  test('has no service navigation links that need sign-in', async () => {
    const { $ } = await load()

    expect($('.govuk-service-navigation')).toHaveLength(0)
    expect($('main').text()).not.toContain('Sign out')
  })

  test('has no problems axe can find', async () => {
    const { response } = await load()

    await expectNoAccessibilityViolations(response.payload)
  })
})

describe('The signed out page', () => {
  let server

  beforeAll(async () => {
    server = await createServer()
    await server.initialize()
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  test('has no service navigation links that need sign-in, and says nothing of a prototype', async () => {
    const response = await server.inject({
      method: 'GET',
      url: '/auth/signed-out'
    })
    const $ = cheerio.load(response.payload)

    expect($('.govuk-service-navigation')).toHaveLength(0)
    expect(normalise($('main').text())).not.toMatch(
      /prototype|made-up|made up|test data/i
    )
  })

  test('has no problems axe can find', async () => {
    const response = await server.inject({
      method: 'GET',
      url: '/auth/signed-out'
    })

    await expectNoAccessibilityViolations(response.payload)
  })
})
