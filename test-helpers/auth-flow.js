import { vi } from 'vitest'

import { config } from '#/config/config.js'
import { backendAddress, meResponse } from './catalogue-api.js'
import { catalogueHandlers } from './catalogue-stubs.js'

/**
 * Helpers for tests that sign a user in through the service's own routes, with
 * Microsoft Entra ID replaced at the boundary: the sign-in redirect, the
 * token exchange, the token refresh and the discovery request are stubbed.
 */

export const sessionCookieName = config.get('auth.sessionCookieName')
export const fakeTenantId = config.get('auth.tenantId')
export const discoveryUri = `https://login.microsoftonline.com/${fakeTenantId}/v2.0/.well-known/openid-configuration`
export const endSessionEndpoint = `https://login.microsoftonline.com/${fakeTenantId}/oauth2/v2.0/logout`
export const fakeAuthorizeUrl =
  'https://login.microsoftonline.com/fake/authorize'
export const fakeUserId = '11111111-1111-1111-1111-111111111111'

export function fakeCredentials(claims = {}) {
  return {
    accessToken: 'fake-access-token',
    refreshToken: 'fake-refresh-token',
    idToken: 'fake-id-token',
    expiresIn: 3600,
    claims: {
      oid: fakeUserId,
      name: 'Test User',
      preferred_username: 'test.user@example.com',
      roles: ['DataSteward'],
      login_hint: 'fake-login-hint',
      ...claims
    }
  }
}

export function parseSetCookies(response) {
  return [response.headers['set-cookie'] ?? []].flat().map((header) => {
    const [pair] = header.split(';')
    const separator = pair.indexOf('=')
    return {
      name: pair.slice(0, separator),
      value: pair.slice(separator + 1),
      header
    }
  })
}

export function storeCookies(response, jar) {
  for (const { name, value } of parseSetCookies(response)) {
    if (value === '') {
      delete jar[name]
    } else {
      jar[name] = value
    }
  }
  return jar
}

export function cookieHeader(jar) {
  return Object.entries(jar)
    .map(([name, value]) => `${name}=${value}`)
    .join('; ')
}

export function setCookieNames(response) {
  return parseSetCookies(response)
    .filter(({ value }) => value !== '')
    .map(({ name }) => name)
}

export function clearedCookieNames(response) {
  return parseSetCookies(response)
    .filter(({ value }) => value === '')
    .map(({ name }) => name)
}

export function postCallback(
  server,
  payload = 'code=fake-code&state=fake-state'
) {
  // Microsoft posts the sign-in response from its own site, so the browser
  // sends none of this service's SameSite=Lax cookies with it.
  return server.inject({
    method: 'POST',
    url: '/auth/callback',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    payload
  })
}

/**
 * Signs a user in through the sign-in, callback and signed-in routes.
 * @returns the cookie jar, and the responses along the way
 */
export async function signIn(server, returnPath = '/') {
  const jar = {}
  const signInResponse = await server.inject({
    method: 'GET',
    url: `/auth/sign-in?next=${encodeURIComponent(returnPath)}`
  })
  storeCookies(signInResponse, jar)

  const callbackResponse = await postCallback(server)
  storeCookies(callbackResponse, jar)

  const jarBeforeSignedIn = { ...jar }
  const signedInResponse = await server.inject({
    method: 'GET',
    url: callbackResponse.headers.location,
    headers: { cookie: cookieHeader(jar) }
  })
  storeCookies(signedInResponse, jar)

  return { jar, jarBeforeSignedIn, callbackResponse, signedInResponse }
}

/**
 * Replaces Microsoft Entra ID at the boundary. Call it in a beforeEach, and
 * restore the spies in an afterEach with vi.restoreAllMocks().
 * @param {object} oidc - the server's hapi-auth-oidc plugin's oidc object
 */
export function stubEntraId(oidc) {
  vi.spyOn(oidc, 'login').mockImplementation((_request, h) =>
    h.redirect(fakeAuthorizeUrl).takeover()
  )
  vi.spyOn(oidc, 'callback').mockResolvedValue(fakeCredentials())
  vi.spyOn(oidc, 'ensureValidToken').mockImplementation((_request, token) => ({
    token,
    refreshed: false
  }))
  // Pages ask the backend who the user is, for the navigation, and the
  // catalogue pages read the lists the contract's examples answer
  const handlers = catalogueHandlers()
  vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
    if (!String(input).startsWith(backendAddress)) {
      return Promise.resolve(
        Response.json({ end_session_endpoint: endSessionEndpoint })
      )
    }

    const handler = handlers[`GET ${new URL(String(input)).pathname}`]
    return Promise.resolve(
      new Response(...(handler ? handler() : meResponse(['DataSteward'])))
    )
  })
}

/**
 * The crumb (CSRF token) a browser would hold after loading a page: the
 * cookie, and the value to send in the form.
 * @param {object} server
 * @param {string} url - a GET page that has a form
 * @param {object} jar - the browser's cookies
 * @returns {Promise<{ crumb: string, jar: object }>}
 */
export async function loadCrumb(server, url, jar) {
  const response = await server.inject({
    method: 'GET',
    url,
    headers: { cookie: cookieHeader(jar) }
  })
  storeCookies(response, jar)

  return { crumb: jar.crumb, jar, response }
}
