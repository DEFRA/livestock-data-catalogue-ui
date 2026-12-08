import { vi } from 'vitest'
import * as cheerio from 'cheerio'

import { createServer } from '#/server/server.js'
import { statusCodes } from '#/server/common/constants/status-codes.js'
import { expectNoAccessibilityViolations } from '#/test-helpers/axe.js'
import {
  clearedCookieNames,
  cookieHeader,
  discoveryUri,
  endSessionEndpoint,
  fakeCredentials,
  loadCrumb,
  sessionCookieName,
  signIn,
  storeCookies,
  stubEntraId
} from '#/test-helpers/auth-flow.js'

const formContentType = 'application/x-www-form-urlencoded'

function normalise(text) {
  return text.replace(/\s+/g, ' ').trim()
}

describe('Signing out', () => {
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

  function post(jar, payload) {
    return server.inject({
      method: 'POST',
      url: '/auth/sign-out',
      headers: { cookie: cookieHeader(jar), 'content-type': formContentType },
      payload
    })
  }

  /** Opens the sign out page for its CSRF token, then presses "Sign out" */
  async function pressSignOut(jar) {
    const { crumb } = await loadCrumb(server, '/auth/sign-out', jar)

    return post(jar, new URLSearchParams({ crumb }).toString())
  }

  async function isSignedIn(jar) {
    const response = await server.inject({
      method: 'GET',
      url: '/',
      headers: { cookie: cookieHeader(jar) }
    })

    return response.statusCode === statusCodes.ok
  }

  describe('The sign out page', () => {
    async function loadPage(jar) {
      const response = await server.inject({
        method: 'GET',
        url: '/auth/sign-out',
        headers: { cookie: cookieHeader(jar) }
      })

      return { response, $: cheerio.load(response.payload) }
    }

    test('asks the user to confirm, with a Sign out button in a POST form', async () => {
      const { jar } = await signIn(server)

      const { response, $ } = await loadPage(jar)

      expect(response.statusCode).toBe(statusCodes.ok)
      expect(normalise($('head > title').text())).toBe(
        'Sign out – Livestock Data Catalogue'
      )
      expect($('h1')).toHaveLength(1)
      expect($('h1').hasClass('govuk-heading-xl')).toBe(true)
      expect(normalise($('h1').text())).toBe('Sign out')
      expect(normalise($('main p.govuk-body').text())).toBe(
        'You will need to sign in again to use the Livestock Data Catalogue.'
      )
      expect($('main form')).toHaveLength(1)
      expect($('main form').attr('method')).toBe('post')
      expect($('main form').attr('action')).toBe('/auth/sign-out')
      expect($('main form button.govuk-button')).toHaveLength(1)
      expect(normalise($('main form button').text())).toBe('Sign out')
      expect($('main form button').attr('type')).toBe('submit')
    })

    test('carries the CSRF token in the form, the same as in its cookie', async () => {
      const { jar } = await signIn(server)
      const { response, $ } = await loadPage(jar)
      storeCookies(response, jar)

      const field = $('main form input[name="crumb"]')

      expect(field).toHaveLength(1)
      expect(field.attr('type')).toBe('hidden')
      expect(field.attr('value')).toBeTruthy()
      expect(field.attr('value')).toBe(jar.crumb)
    })

    test('has the Sign out link in the service navigation pointing at the page, not signing out', async () => {
      const { jar } = await signIn(server)

      const { $ } = await loadPage(jar)

      expect(
        $('.govuk-service-navigation a[href="/auth/sign-out"]').text().trim()
      ).toBe('Sign out')
    })

    test('is never kept by the browser', async () => {
      const { jar } = await signIn(server)

      const { response } = await loadPage(jar)

      expect(response.headers['cache-control']).toBe('no-store')
    })

    test('opens for someone whose session has already ended, so they can still sign out of Microsoft', async () => {
      const response = await server.inject({
        method: 'GET',
        url: '/auth/sign-out'
      })

      expect(response.statusCode).toBe(statusCodes.ok)
      expect(cheerio.load(response.payload)('main form button')).toHaveLength(1)
    })

    test.each([
      ['someone who is signed in', true],
      ['someone who is not signed in', false]
    ])('has no problems axe can find for %s', async (_who, signedIn) => {
      const jar = signedIn ? (await signIn(server)).jar : {}

      const { response } = await loadPage(jar)

      await expectNoAccessibilityViolations(response.payload)
    })
  })

  describe('A GET request', () => {
    test('never signs the user out, so a link on another site cannot do it', async () => {
      const saveSession = vi.spyOn(server.userSessionCache, 'set')
      const { jar } = await signIn(server)
      const [sessionId] = saveSession.mock.calls[0]
      globalThis.fetch.mockClear()

      const response = await server.inject({
        method: 'GET',
        url: '/auth/sign-out',
        headers: { cookie: cookieHeader(jar) }
      })

      expect(response.statusCode).toBe(statusCodes.ok)
      expect(clearedCookieNames(response)).not.toContain(sessionCookieName)
      expect(await server.userSessionCache.get(sessionId)).not.toBeNull()
      expect(globalThis.fetch).not.toHaveBeenCalled()
      expect(await isSignedIn(jar)).toBe(true)
    })
  })

  describe('Pressing the Sign out button', () => {
    test('ends the session and sends the user to Microsoft to sign out', async () => {
      const { jar } = await signIn(server)

      const response = await pressSignOut(jar)
      const location = new URL(response.headers.location)

      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(`${location.origin}${location.pathname}`).toBe(endSessionEndpoint)
      expect(location.searchParams.get('post_logout_redirect_uri')).toBe(
        'http://localhost:3000/auth/signed-out'
      )
      expect(location.searchParams.get('logout_hint')).toBe('fake-login-hint')
      expect(globalThis.fetch).toHaveBeenCalledWith(
        discoveryUri,
        expect.objectContaining({ signal: expect.any(AbortSignal) })
      )
      expect(clearedCookieNames(response)).toContain(sessionCookieName)
    })

    test('URL-encodes every parameter sent to Microsoft', async () => {
      oidc.callback.mockResolvedValue(
        fakeCredentials({ login_hint: 'fake hint&prompt=login' })
      )
      const { jar } = await signIn(server)

      const response = await pressSignOut(jar)

      expect(response.headers.location).toBe(
        `${endSessionEndpoint}?post_logout_redirect_uri=http%3A%2F%2Flocalhost%3A3000%2Fauth%2Fsigned-out&logout_hint=fake+hint%26prompt%3Dlogin`
      )
    })

    test('leaves out the logout hint when Microsoft did not send one', async () => {
      oidc.callback.mockResolvedValue(
        fakeCredentials({ login_hint: undefined })
      )
      const { jar } = await signIn(server)

      const response = await pressSignOut(jar)

      expect(
        new URL(response.headers.location).searchParams.has('logout_hint')
      ).toBe(false)
    })

    test('stops the old session cookie working', async () => {
      const { jar } = await signIn(server)
      const oldJar = { ...jar }
      await pressSignOut(jar)

      const response = await server.inject({
        method: 'GET',
        url: '/',
        headers: { cookie: cookieHeader(oldJar) }
      })

      expect(response.statusCode).toBe(302)
      expect(response.headers.location).toBe('/auth/sign-in?next=%2F')
    })

    test('ends only that session, so the user stays signed in elsewhere', async () => {
      const first = await signIn(server)
      const second = await signIn(server)
      const secondJar = { ...second.jar }

      await pressSignOut(first.jar)

      expect(await isSignedIn(first.jar)).toBe(false)
      expect(await isSignedIn(secondJar)).toBe(true)
    })

    test('still clears the session cookie when the session store cannot be reached', async () => {
      const { jar } = await signIn(server)
      vi.spyOn(server.userSessionCache, 'drop').mockRejectedValueOnce(
        new Error('connection lost')
      )

      const response = await pressSignOut(jar)

      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(response.headers.location).toMatch(endSessionEndpoint)
      expect(clearedCookieNames(response)).toContain(sessionCookieName)
    })

    test.each([
      [
        'Microsoft cannot be reached',
        () => Promise.reject(new TypeError('fetch failed'))
      ],
      [
        'Microsoft returns an error',
        () => Promise.resolve(new Response('Unavailable', { status: 503 }))
      ],
      [
        'Microsoft returns no sign-out address',
        () => Promise.resolve(Response.json({}))
      ],
      [
        'the sign-out address is on another site',
        () =>
          Promise.resolve(
            Response.json({
              end_session_endpoint: 'https://evil.example/logout'
            })
          )
      ]
    ])(
      'still signs the user out of this service when %s',
      async (_scenario, discoveryResponse) => {
        const saveSession = vi.spyOn(server.userSessionCache, 'set')
        const { jar } = await signIn(server)
        const [sessionId] = saveSession.mock.calls[0]
        globalThis.fetch.mockImplementation(discoveryResponse)

        const response = await pressSignOut(jar)

        expect(response.statusCode).toBe(statusCodes.seeOther)
        expect(response.headers.location).toBe('/auth/signed-out')
        expect(clearedCookieNames(response)).toContain(sessionCookieName)
        expect(await server.userSessionCache.get(sessionId)).toBeNull()
      }
    )

    test('sends a user whose session has already ended to Microsoft to sign out', async () => {
      const response = await pressSignOut({})
      const location = new URL(response.headers.location)

      expect(response.statusCode).toBe(statusCodes.seeOther)
      expect(`${location.origin}${location.pathname}`).toBe(endSessionEndpoint)
      expect(location.searchParams.has('logout_hint')).toBe(false)
    })
  })

  describe('A POST request that is not from the Sign out button', () => {
    async function expectStillSignedIn(jar, response, sessionId) {
      expect(clearedCookieNames(response)).not.toContain(sessionCookieName)
      expect(await server.userSessionCache.get(sessionId)).not.toBeNull()
      expect(globalThis.fetch).not.toHaveBeenCalled()
      expect(await isSignedIn(jar)).toBe(true)
    }

    async function signInAndLoadCrumb() {
      const saveSession = vi.spyOn(server.userSessionCache, 'set')
      const { jar } = await signIn(server)
      const [sessionId] = saveSession.mock.calls[0]
      const { crumb } = await loadCrumb(server, '/auth/sign-out', jar)
      globalThis.fetch.mockClear()

      return { jar, sessionId, crumb }
    }

    test('is refused without the CSRF token, and does not sign the user out', async () => {
      const { jar, sessionId } = await signInAndLoadCrumb()

      const response = await post(jar, '')

      expect(response.statusCode).toBe(statusCodes.forbidden)
      await expectStillSignedIn(jar, response, sessionId)
    })

    test('is refused with the wrong CSRF token, and does not sign the user out', async () => {
      const { jar, sessionId } = await signInAndLoadCrumb()

      const response = await post(jar, 'crumb=not-the-token')

      expect(response.statusCode).toBe(statusCodes.forbidden)
      await expectStillSignedIn(jar, response, sessionId)
    })

    test('is refused when the token is sent but the browser has no CSRF cookie, as from another site', async () => {
      const { jar, sessionId, crumb } = await signInAndLoadCrumb()
      const { crumb: _crumbCookie, ...jarWithoutCrumb } = jar

      const response = await post(
        jarWithoutCrumb,
        new URLSearchParams({ crumb }).toString()
      )

      expect(response.statusCode).toBe(statusCodes.forbidden)
      await expectStillSignedIn(jar, response, sessionId)
    })

    test('is refused when it has fields the page does not send', async () => {
      const { jar, sessionId, crumb } = await signInAndLoadCrumb()

      const response = await post(
        jar,
        new URLSearchParams({ crumb, next: 'https://evil.example' }).toString()
      )

      expect(response.statusCode).toBe(statusCodes.badRequest)
      await expectStillSignedIn(jar, response, sessionId)
    })

    test('is refused when it is not a form', async () => {
      const { jar, sessionId, crumb } = await signInAndLoadCrumb()

      const response = await server.inject({
        method: 'POST',
        url: '/auth/sign-out',
        headers: {
          cookie: cookieHeader(jar),
          'content-type': 'application/json'
        },
        payload: JSON.stringify({ crumb })
      })

      expect(response.statusCode).toBe(statusCodes.unsupportedMediaType)
      await expectStillSignedIn(jar, response, sessionId)
    })
  })
})
