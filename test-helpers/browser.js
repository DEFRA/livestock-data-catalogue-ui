import * as cheerio from 'cheerio'

import { cookieHeader, storeCookies } from './auth-flow.js'

/**
 * A browser for page tests that need a session: it keeps the cookies the
 * server sets between requests (the session and the CSRF token), as a real
 * browser does, and sends forms the way a browser does. The user is signed in
 * by injecting credentials, so Microsoft Entra ID isn't involved.
 */

const formContentType = 'application/x-www-form-urlencoded'

/**
 * Credentials for a signed-in user, who has an access token for the API.
 * @param {string} [id]
 */
export function signedInAs(id = '11111111-1111-1111-1111-111111111111') {
  return {
    strategy: 'session',
    credentials: {
      id,
      displayName: 'Test User',
      accessToken: 'fake-access-token'
    }
  }
}

/**
 * @param {URLSearchParams} params
 * @param {Record<string, string|string[]>} fields - an array sends the field
 * once for each value
 */
function appendFields(params, fields) {
  for (const [name, value] of Object.entries(fields)) {
    for (const each of [value].flat()) {
      params.append(name, each)
    }
  }
  return params
}

/**
 * @param {import('@hapi/hapi').Server} server - initialised
 * @param {object} [auth] - the credentials to inject; none is signed out
 */
export function createBrowser(server, auth = signedInAs()) {
  const jar = {}

  async function send(options) {
    const response = await server.inject({
      ...options,
      ...(auth ? { auth } : {}),
      headers: { ...options.headers, cookie: cookieHeader(jar) }
    })
    storeCookies(response, jar)

    return { response, $: cheerio.load(response.payload) }
  }

  return {
    jar,

    get(url) {
      return send({ method: 'GET', url })
    },

    /**
     * Sends a form with the CSRF token from the cookie, as the page's hidden
     * field would, unless a test gives another or none.
     * @param {string} url
     * @param {Record<string, string|string[]>} [fields]
     * @param {object} [options]
     * @param {string|null} [options.crumb] - null sends no token
     */
    post(url, fields = {}, { crumb = jar.crumb } = {}) {
      const params = new URLSearchParams()
      if (crumb !== null && crumb !== undefined) {
        params.append('crumb', crumb)
      }
      appendFields(params, fields)

      return send({
        method: 'POST',
        url,
        headers: { 'content-type': formContentType },
        payload: params.toString()
      })
    },

    /**
     * Opens a page, so the browser has the CSRF token, then sends a form.
     * @param {string} pageUrl - the page that has the form
     * @param {string} url - where the form posts to
     * @param {Record<string, string|string[]>} fields
     */
    async submit(pageUrl, url, fields) {
      await send({ method: 'GET', url: pageUrl })
      return this.post(url, fields)
    }
  }
}
