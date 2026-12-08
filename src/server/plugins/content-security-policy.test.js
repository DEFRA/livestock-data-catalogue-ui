import { createServer } from '#/server/server.js'

describe('#contentSecurityPolicy', () => {
  let server

  beforeAll(async () => {
    server = await createServer()
    await server.initialize()
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  test('Should set the CSP policy header', async () => {
    const resp = await server.inject({
      method: 'GET',
      url: '/'
    })

    expect(resp.headers['content-security-policy']).toBeDefined()
  })

  test('Should send the same policy as before the dependency update, apart from the random nonces', async () => {
    const resp = await server.inject({
      method: 'GET',
      url: '/'
    })

    const policy = resp.headers['content-security-policy'].replaceAll(
      /'nonce-[0-9a-f]{32}'/g,
      "'nonce-RANDOM'"
    )

    expect(policy.split(';')).toEqual([
      "base-uri 'self'",
      "connect-src 'self' wss data: https://www.google.com https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com",
      "default-src 'self'",
      "font-src 'self' data:",
      "form-action 'self'",
      "frame-ancestors 'none'",
      'frame-src https://www.googletagmanager.com',
      "img-src 'self' data:",
      "manifest-src 'self'",
      "media-src 'self'",
      "object-src 'none'",
      "script-src 'self' 'sha256-GUQ5ad8JK5KmEWmROf3LZd9ge94daqNvd8xy9YS1iDw=' https://*.googletagmanager.com https://*.google-analytics.com 'nonce-RANDOM'",
      "style-src 'self' 'nonce-RANDOM'",
      "worker-src 'self'"
    ])
  })

  test('Should use a different nonce on every request', async () => {
    const nonceOf = async () =>
      (await server.inject({ method: 'GET', url: '/' })).headers[
        'content-security-policy'
      ].match(/script-src [^;]*'nonce-([0-9a-f]{32})'/)[1]

    expect(await nonceOf()).not.toBe(await nonceOf())
  })
})
