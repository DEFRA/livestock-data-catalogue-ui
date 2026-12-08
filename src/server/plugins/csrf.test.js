import { createServer } from '#/server/server.js'
import { statusCodes } from '#/server/common/constants/status-codes.js'
import { csrf } from './csrf.js'

function crumbCookieHeader(response) {
  return [response.headers['set-cookie']]
    .flat()
    .find((cookie) => cookie?.startsWith('crumb='))
}

describe('#csrf', () => {
  let server

  beforeAll(async () => {
    server = await createServer()
    await server.initialize()
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  test('Should set the crumb cookie as HttpOnly and SameSite=Strict, because the token reaches forms from the server-rendered page, not from JavaScript', async () => {
    const response = await server.inject({ method: 'GET', url: '/cookies' })
    const cookie = crumbCookieHeader(response)

    expect(cookie).toBeDefined()
    expect(cookie).toMatch(/;\s*HttpOnly/i)
    expect(cookie).toMatch(/;\s*SameSite=Strict/i)
    expect(cookie).toMatch(/;\s*Path=\//i)
  })

  test('Should be configured explicitly, so a change of hapi’s defaults cannot weaken the cookie', () => {
    expect(csrf.options.cookieOptions).toMatchObject({
      isHttpOnly: true,
      isSameSite: 'Strict'
    })
  })

  test('Should leave the crumb cookie without the Secure flag outside production, where there is no HTTPS', async () => {
    const response = await server.inject({ method: 'GET', url: '/cookies' })

    expect(crumbCookieHeader(response)).not.toMatch(/;\s*Secure/i)
  })

  test('Should still put the same token in the sign-out form', async () => {
    const response = await server.inject({
      method: 'GET',
      url: '/auth/sign-out'
    })
    const cookieValue = /^crumb=([^;]+)/.exec(crumbCookieHeader(response))[1]

    expect(response.statusCode).toBe(statusCodes.ok)
    expect(response.payload).toContain(`name="crumb" value="${cookieValue}"`)
  })

  test('Should refuse a POST without the token', async () => {
    const response = await server.inject({
      method: 'POST',
      url: '/auth/sign-out',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      payload: ''
    })

    expect(response.statusCode).toBe(statusCodes.forbidden)
  })
})
