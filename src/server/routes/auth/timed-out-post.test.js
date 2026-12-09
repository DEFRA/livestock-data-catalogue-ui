import { vi } from 'vitest'
import * as cheerio from 'cheerio'

import { config } from '#/config/config.js'
import { createServer } from '#/server/server.js'
import { statusCodes } from '#/server/common/constants/status-codes.js'
import { createAddress } from '#/server/routes/manage/manage-paths.js'
import { expectNoAccessibilityViolations } from '#/test-helpers/axe.js'
import {
  clearedCookieNames,
  cookieHeader,
  loadCrumb,
  postCallback,
  signIn,
  stubEntraId
} from '#/test-helpers/auth-flow.js'
import { backendAddress } from '#/test-helpers/catalogue-api.js'

const formContentType = 'application/x-www-form-urlencoded'
const sessionCookieName = config.get('auth.sessionCookieName')
const absoluteTtl = config.get('session.absoluteTtl')
const madeUpAnswer = 'A made-up title that must not be kept'

function normalise(text) {
  return text.replace(/\s+/g, ' ').trim()
}

describe('A form posted after the session ended', () => {
  let server
  let oidc

  beforeAll(async () => {
    server = await createServer()
    await server.initialize()
    oidc = server.plugins['hapi-auth-oidc'].oidc
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  beforeEach(() => {
    stubEntraId(oidc)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  function post(jar, fields) {
    return server.inject({
      method: 'POST',
      url: createAddress,
      headers: { cookie: cookieHeader(jar), 'content-type': formContentType },
      payload: new URLSearchParams(fields).toString()
    })
  }

  /** The user is on the form, with its CSRF token, when their session ends */
  async function signedInOnTheForm() {
    const saveSession = vi.spyOn(server.userSessionCache, 'set')
    const { jar } = await signIn(server)
    const [sessionId] = saveSession.mock.calls[0]
    const { crumb } = await loadCrumb(server, createAddress, jar)

    return { jar, crumb, sessionId }
  }

  function backendWrites() {
    return globalThis.fetch.mock.calls.filter(
      ([input, init]) =>
        String(input).startsWith(backendAddress) &&
        init?.method !== undefined &&
        init.method !== 'GET'
    )
  }

  describe('When the session has gone from the store', () => {
    let response
    let $
    let crumb

    beforeEach(async () => {
      const form = await signedInOnTheForm()
      crumb = form.crumb
      await server.userSessionCache.drop(form.sessionId)
      globalThis.fetch.mockClear()

      response = await post(form.jar, { crumb, title: madeUpAnswer })
      $ = cheerio.load(response.payload)
    })

    test('shows the signed out page with status 401, not a sign in redirect', () => {
      expect(response.statusCode).toBe(statusCodes.unauthorized)
      expect(response.headers.location).toBeUndefined()
      expect(normalise($('head > title').text())).toBe(
        'For your security, we signed you out – Livestock Data Catalogue'
      )
      expect(normalise($('h1').text())).toBe(
        'For your security, we signed you out'
      )
    })

    test('says "We did not save your answer." under the heading', () => {
      expect(normalise($('main h1 + p').text())).toBe(
        'We did not save your answer.'
      )
    })

    test('sends nothing to the API', () => {
      expect(backendWrites()).toEqual([])
      expect(
        globalThis.fetch.mock.calls.filter(([input]) =>
          String(input).startsWith(backendAddress)
        )
      ).toEqual([])
    })

    test('offers "Sign in", which returns to the form address, with no query and none of the answer', () => {
      const button = $('main a.govuk-button')

      expect(button).toHaveLength(1)
      expect(normalise(button.text())).toBe('Sign in')
      expect(button.attr('href')).toBe(
        `/auth/sign-in?next=${encodeURIComponent(createAddress)}`
      )
      expect(response.payload).not.toContain(madeUpAnswer)
      expect(response.payload).not.toContain(crumb)
    })

    test('clears the session cookie, which no longer works', () => {
      expect(clearedCookieNames(response)).toContain(sessionCookieName)
    })

    test('is never kept by the browser, and has no navigation that needs sign in', () => {
      expect(response.headers['cache-control']).toBe('no-store')
      expect($('.govuk-service-navigation')).toHaveLength(0)
      expect($('dialog')).toHaveLength(0)
    })

    test('has no problems axe can find', async () => {
      await expectNoAccessibilityViolations(response.payload)
    })
  })

  test('shows the same page when the user reached the absolute limit while on the form', async () => {
    const { jar, crumb, sessionId } = await signedInOnTheForm()
    const session = await server.userSessionCache.get(sessionId)
    await server.userSessionCache.set(sessionId, {
      ...session,
      signedInAt: new Date(Date.now() - absoluteTtl - 1000).toISOString()
    })

    const response = await post(jar, { crumb, title: madeUpAnswer })
    const $ = cheerio.load(response.payload)

    expect(response.statusCode).toBe(statusCodes.unauthorized)
    expect(normalise($('main h1 + p').text())).toBe(
      'We did not save your answer.'
    )
  })

  test('shows the same page when there is no session cookie at all, and no CSRF token', async () => {
    const response = await post({}, { title: madeUpAnswer })
    const $ = cheerio.load(response.payload)

    expect(response.statusCode).toBe(statusCodes.unauthorized)
    expect(normalise($('main h1 + p').text())).toBe(
      'We did not save your answer.'
    )
    expect($('main a.govuk-button').attr('href')).toBe(
      `/auth/sign-in?next=${encodeURIComponent(createAddress)}`
    )
  })

  test('still sends a GET with no valid session to sign in, then back to the page', async () => {
    const response = await server.inject({ method: 'GET', url: createAddress })

    expect(response.statusCode).toBe(statusCodes.found)
    expect(response.headers.location).toBe(
      `/auth/sign-in?next=${encodeURIComponent(createAddress)}`
    )
  })

  test('does not say the answer was not saved when Microsoft posts a sign in response that is refused', async () => {
    const response = await postCallback(server, 'BAD=1')

    expect(response.statusCode).toBe(statusCodes.unauthorized)
    expect(response.payload).not.toContain('We did not save your answer')
  })

  test('does not say the answer was not saved when a signed in user is refused for another reason', async () => {
    const { jar } = await signedInOnTheForm()

    const response = await post(jar, { title: madeUpAnswer })

    expect(response.statusCode).toBe(statusCodes.forbidden)
    expect(response.payload).not.toContain('We did not save your answer')
  })
})
