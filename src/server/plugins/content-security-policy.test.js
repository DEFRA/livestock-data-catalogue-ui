import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import path from 'node:path'

import { config } from '#/config/config.js'
import { createServer } from '#/server/server.js'
import { authOidc } from './auth-oidc.js'

// The script GOV.UK Frontend's template runs inline, before the page loads,
// to add the "js-enabled" class. The policy allows it by its hash.
const inlineScriptPattern =
  /<script[^>]*>(document\.body\.className[^<]*)<\/script>/

function hashOfTemplateInlineScript() {
  const template = readFileSync(
    path.join(
      config.get('root'),
      'node_modules/govuk-frontend/dist/govuk/template.njk'
    ),
    'utf8'
  )
  const script = inlineScriptPattern.exec(template)?.[1]

  return `'sha256-${createHash('sha256').update(script).digest('base64')}'`
}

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

  test('Should send the template content security policy, apart from the random nonces', async () => {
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
      "connect-src 'self'",
      "default-src 'self'",
      "font-src 'self' data:",
      "form-action 'self' https://login.microsoftonline.com",
      "frame-ancestors 'none'",
      "img-src 'self' data:",
      "manifest-src 'self'",
      "media-src 'self'",
      "object-src 'none'",
      "script-src 'self' 'sha256-GUQ5ad8JK5KmEWmROf3LZd9ge94daqNvd8xy9YS1iDw=' 'nonce-RANDOM'",
      "style-src 'self' 'nonce-RANDOM'",
      "worker-src 'self'"
    ])
  })

  test('Should only let the page connect back to the service: no wss and no data: connections', async () => {
    const resp = await server.inject({ method: 'GET', url: '/' })
    const connectSources = resp.headers['content-security-policy']
      .split(';')
      .find((directive) => directive.startsWith('connect-src'))

    expect(connectSources).toBe("connect-src 'self'")
    expect(connectSources).not.toMatch(/wss|data:|\*/)
  })

  test('Should let a form send the user on to Entra ID only, because the sign-out form is answered with a redirect to its sign-out page', async () => {
    const resp = await server.inject({ method: 'GET', url: '/' })
    const formAction = resp.headers['content-security-policy']
      .split(';')
      .find((directive) => directive.startsWith('form-action'))
    const entraOrigin = new URL(authOidc.options.oidc.discoveryUri).origin

    expect(entraOrigin).toBe('https://login.microsoftonline.com')
    expect(formAction).toBe(`form-action 'self' ${entraOrigin}`)
    expect(formAction).not.toMatch(/\*|https:(\s|$)|http:/)
  })

  test('Should only let a page set its base address to the service itself', async () => {
    const resp = await server.inject({ method: 'GET', url: '/' })

    expect(resp.headers['content-security-policy'].split(';')).toContain(
      "base-uri 'self'"
    )
  })

  test('Should name no Google host (no analytics in Phase 1, UD9)', async () => {
    const resp = await server.inject({ method: 'GET', url: '/' })

    expect(resp.headers['content-security-policy']).not.toMatch(
      /google|googletagmanager|analytics/i
    )
  })

  test('Should use a different nonce on every request', async () => {
    const nonceOf = async () =>
      (await server.inject({ method: 'GET', url: '/' })).headers[
        'content-security-policy'
      ].match(/script-src [^;]*'nonce-([0-9a-f]{32})'/)[1]

    expect(await nonceOf()).not.toBe(await nonceOf())
  })

  test('Should allow the inline script in GOV.UK Frontend’s template by its hash, so the hash must match the installed version', async () => {
    // A page anyone can open, so the response is a page, not a redirect
    const resp = await server.inject({ method: 'GET', url: '/cookies' })
    const scriptSources = /script-src ([^;]*)/
      .exec(resp.headers['content-security-policy'])[1]
      .split(' ')
    const pageScript = /<script>(document\.body[^<]*)<\/script>/.exec(
      resp.payload
    )?.[1]
    const pageScriptHash = `'sha256-${createHash('sha256').update(pageScript).digest('base64')}'`

    // Computed from the template file, not copied from the policy, so a
    // GOV.UK Frontend update that changes the script fails here, not in a
    // browser that blocks it
    expect(hashOfTemplateInlineScript()).toMatch(
      /^'sha256-[A-Za-z0-9+/]{43}='$/
    )
    expect(scriptSources).toContain(hashOfTemplateInlineScript())
    expect(pageScriptHash).toBe(hashOfTemplateInlineScript())
  })
})
