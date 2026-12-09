import * as cheerio from 'cheerio'

import { statusCodes } from '#/server/common/constants/status-codes.js'
import { createServer } from '#/server/server.js'
import { stubBackend } from '#/test-helpers/catalogue-api.js'
import { catalogueHandlers } from '#/test-helpers/catalogue-stubs.js'

const signedInUser = {
  id: '11111111-1111-1111-1111-111111111111',
  displayName: 'Test User',
  accessToken: 'fake-access-token'
}
const signedIn = { strategy: 'session', credentials: signedInUser }
const forbiddenPath = '/test-forbidden-page'
const errorPath = '/test-error-page'
const redirectStatus = 302

describe('#cacheControl', () => {
  beforeEach(() => {
    stubBackend(catalogueHandlers())
  })

  let server

  beforeAll(async () => {
    server = await createServer()
    // A page that refuses with a 403 status, as later refusal pages will
    server.route({
      method: 'GET',
      path: forbiddenPath,
      options: { auth: false },
      handler: (_request, h) =>
        h
          .view('error/problem', {
            pageTitle: 'Forbidden'
          })
          .code(statusCodes.forbidden)
    })
    // A page that fails with an error nobody expected
    server.route({
      method: 'GET',
      path: errorPath,
      options: { auth: false },
      handler: () => {
        throw new Error('A fake unexpected error')
      }
    })
    await server.initialize()
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  test.each([
    ['the home page', '/', signedIn, statusCodes.ok],
    ['the cookies page', '/cookies', undefined, statusCodes.ok],
    ['the signed-out page', '/auth/signed-out', undefined, statusCodes.ok],
    [
      'a page with a 403 status',
      forbiddenPath,
      undefined,
      statusCodes.forbidden
    ],
    [
      'the page not found page',
      '/no-such-page',
      signedIn,
      statusCodes.notFound
    ],
    [
      'the something went wrong page',
      errorPath,
      undefined,
      statusCodes.internalServerError
    ],
    ['a redirect to sign in', '/', undefined, redirectStatus]
  ])('Should send no-store with %s', async (_name, url, auth, statusCode) => {
    const response = await server.inject({ method: 'GET', url, auth })

    expect(response.statusCode).toBe(statusCode)
    expect(response.headers['cache-control']).toBe('no-store')
  })

  test('Should leave the health check alone, as it is not a page', async () => {
    const response = await server.inject({ method: 'GET', url: '/health' })

    expect(response.statusCode).toBe(statusCodes.ok)
    expect(response.headers['cache-control']).not.toBe('no-store')
  })

  test.each([
    ['the home page', '/', signedIn],
    ['the cookies page', '/cookies', undefined],
    ['the signed-out page', '/auth/signed-out', undefined],
    ['the page not found page', '/no-such-page', signedIn]
  ])('Should not load Google Tag Manager on %s', async (_name, url, auth) => {
    const response = await server.inject({ method: 'GET', url, auth })
    const $ = cheerio.load(response.payload)

    // "gtm" as a word, not as 3 letters, which a random CSRF token can hold
    expect(response.payload).not.toMatch(/google|googletagmanager|\bgtm\b/i)
    expect($('iframe')).toHaveLength(0)
    expect($('.govuk-cookie-banner')).toHaveLength(0)
    expect($('script[src^="http"]')).toHaveLength(0)
  })
})
