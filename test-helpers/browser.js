import * as cheerio from 'cheerio'

import { cookieHeader, storeCookies } from './auth-flow.js'

const formContentType = 'application/x-www-form-urlencoded'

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

function appendFields(params, fields) {
  for (const [name, value] of Object.entries(fields)) {
    for (const each of [value].flat()) {
      params.append(name, each)
    }
  }
  return params
}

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

    async submit(pageUrl, url, fields) {
      await send({ method: 'GET', url: pageUrl })
      return this.post(url, fields)
    }
  }
}
