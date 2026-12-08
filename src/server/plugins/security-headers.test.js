import { vi } from 'vitest'
import hapi from '@hapi/hapi'
import Boom from '@hapi/boom'

import { createServer } from '#/server/server.js'
import { statusCodes } from '#/server/common/constants/status-codes.js'
import { securityHeaders } from './security-headers.js'
import { stubBackend } from '#/test-helpers/catalogue-api.js'
import { catalogueHandlers } from '#/test-helpers/catalogue-stubs.js'

const signedIn = {
  strategy: 'session',
  credentials: {
    id: '11111111-1111-1111-1111-111111111111',
    displayName: 'Test User',
    accessToken: 'fake-access-token'
  }
}

const expectedPermissionsPolicy = [
  'accelerometer=()',
  'autoplay=()',
  'camera=()',
  'display-capture=()',
  'encrypted-media=()',
  'fullscreen=()',
  'geolocation=()',
  'gyroscope=()',
  'hid=()',
  'idle-detection=()',
  'magnetometer=()',
  'microphone=()',
  'midi=()',
  'payment=()',
  'picture-in-picture=()',
  'publickey-credentials-get=()',
  'screen-wake-lock=()',
  'serial=()',
  'usb=()',
  'web-share=()',
  'xr-spatial-tracking=()'
].join(', ')

describe('Security headers', () => {
  beforeEach(() => {
    stubBackend(catalogueHandlers())
  })

  let server

  beforeAll(async () => {
    server = await createServer()
    server.route({
      method: 'GET',
      path: '/test-unexpected-error',
      options: { auth: false },
      handler() {
        throw new Error('A fake unexpected error')
      }
    })
    server.route({
      method: 'GET',
      path: '/test-boom-without-a-page',
      options: { auth: false },
      handler() {
        throw Boom.badRequest('A fake bad request')
      }
    })
    await server.initialize()
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  test.each([
    ['a page', '/', signedIn, statusCodes.ok],
    [
      'a page for someone who is not signed in',
      '/cookies',
      undefined,
      statusCodes.ok
    ],
    [
      'the page not found page',
      '/no-such-page',
      undefined,
      statusCodes.notFound
    ],
    [
      'the problem page',
      '/test-unexpected-error',
      undefined,
      statusCodes.internalServerError
    ],
    [
      'a refused request',
      '/test-boom-without-a-page',
      undefined,
      statusCodes.badRequest
    ],
    ['a redirect to sign in', '/', undefined, 302],
    ['the health check', '/health', undefined, statusCodes.ok]
  ])('Should be sent with %s', async (_name, url, auth, statusCode) => {
    const response = await server.inject({ method: 'GET', url, auth })

    expect(response.statusCode).toBe(statusCode)
    expect(response.headers['referrer-policy']).toBe('no-referrer')
    expect(response.headers['permissions-policy']).toBe(
      expectedPermissionsPolicy
    )
    expect(response.headers['x-robots-tag']).toBe('noindex, nofollow')
    expect(response.headers['x-content-type-options']).toBe('nosniff')
    expect(response.headers['x-frame-options']).toBe('DENY')
    expect(response.headers['strict-transport-security']).toContain(
      'max-age=31536000'
    )
  })

  test('Should be sent with a refused POST, such as a missing CSRF token', async () => {
    const response = await server.inject({
      method: 'POST',
      url: '/auth/sign-out',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      payload: ''
    })

    expect(response.statusCode).toBe(statusCodes.forbidden)
    expect(response.headers['referrer-policy']).toBe('no-referrer')
    expect(response.headers['permissions-policy']).toBe(
      expectedPermissionsPolicy
    )
    expect(response.headers['x-robots-tag']).toBe('noindex, nofollow')
  })

  test('Should be sent with a static file, which the service answers itself', async () => {
    const response = await server.inject({
      method: 'GET',
      url: '/favicon.ico'
    })

    expect(response.headers['referrer-policy']).toBe('no-referrer')
    expect(response.headers['permissions-policy']).toBe(
      expectedPermissionsPolicy
    )
    expect(response.headers['x-robots-tag']).toBe('noindex, nofollow')
  })

  test('Should turn off the features the service does not use, for every origin', async () => {
    const response = await server.inject({ method: 'GET', url: '/cookies' })
    const features = response.headers['permissions-policy'].split(', ')

    expect(features).toEqual(
      expect.arrayContaining([
        'camera=()',
        'microphone=()',
        'geolocation=()',
        'payment=()',
        'usb=()'
      ])
    )
    expect(features.every((feature) => feature.endsWith('=()'))).toBe(true)
  })

  test('Should not send the X-XSS-Protection header, which browsers have dropped and which can add flaws', async () => {
    const response = await server.inject({
      method: 'GET',
      url: '/cookies'
    })

    expect(response.headers['x-xss-protection']).toBeUndefined()
  })

  test('Should be sent with an error that is not turned into a page, because the plugin does not rely on the error pages', async () => {
    const isolated = hapi.server()
    isolated.route({
      method: 'GET',
      path: '/refused',
      handler() {
        throw Boom.badRequest('A fake bad request')
      }
    })
    await isolated.register(securityHeaders)

    const response = await isolated.inject({ method: 'GET', url: '/refused' })

    expect(response.statusCode).toBe(statusCodes.badRequest)
    expect(response.headers['permissions-policy']).toBe(
      expectedPermissionsPolicy
    )
    expect(response.headers['x-robots-tag']).toBe('noindex, nofollow')
  })

  test('Should not let a page be framed, or send the referrer to any other site', async () => {
    const response = await server.inject({ method: 'GET', url: '/cookies' })

    expect(response.headers['x-frame-options']).toBe('DENY')
    expect(response.headers['content-security-policy']).toContain(
      "frame-ancestors 'none'"
    )
    expect(response.headers['referrer-policy']).toBe('no-referrer')
  })
})
