import { Writable } from 'node:stream'
import hapi from '@hapi/hapi'

import { requestLogger } from './request-logger.js'

const fakeSearchWords = 'fake-search-words'
const fakeName = 'fake-person-name'
const fakeToken = 'eyJfake.token.value'

/**
 * A server with the request logger, writing its log lines to memory. The
 * template's options print with pino-pretty, so the transport is replaced.
 */
async function createLoggingServer() {
  const lines = []
  const stream = new Writable({
    write(chunk, _encoding, callback) {
      lines.push(chunk.toString())
      callback()
    }
  })
  const { transport: _transport, ...options } = requestLogger.options
  const server = hapi.server()

  await server.register({
    plugin: requestLogger.plugin,
    options: { ...options, enabled: true, level: 'info', stream }
  })
  server.route([
    { method: 'GET', path: '/data-assets', handler: () => 'ok' },
    {
      method: 'GET',
      path: '/logs-from-the-handler',
      handler(request) {
        request.logger.info('A message from the handler')
        return 'ok'
      }
    },
    { method: 'GET', path: '/health', handler: () => 'ok' },
    {
      method: 'GET',
      path: '/fails',
      handler() {
        throw Object.assign(new Error(`Token ${fakeToken} for ${fakeName}`), {
          error: 'invalid_grant'
        })
      }
    },
    {
      method: 'GET',
      path: '/logs-library-messages',
      handler(request) {
        request.logger.info(
          `Token for user ${fakeName} expiring, attempting to refresh`
        )
        request.logger.error(
          new Error(`AADSTS70008 ${fakeToken}`),
          `Post login failed: ${fakeToken}`
        )
        return 'ok'
      }
    },
    { method: 'GET', path: '/public/app.css', handler: () => 'ok' }
  ])
  await server.initialize()

  return { server, lines }
}

describe('#requestLogger', () => {
  let server
  let lines

  beforeEach(async () => {
    ;({ server, lines } = await createLoggingServer())
  })

  afterEach(async () => {
    await server.stop({ timeout: 0 })
  })

  async function logsFor(url) {
    await server.inject({ method: 'GET', url })
    // hapi-pino writes when the response event fires, after inject resolves
    await new Promise((resolve) => setTimeout(resolve, 20))
    return lines.map((line) => JSON.parse(line))
  }

  test('Should log the path of the request', async () => {
    const entries = await logsFor('/data-assets')
    const completed = entries.find((entry) => entry.res)

    expect(completed.req.url).toBe('/data-assets')
    expect(completed.req.method).toBe('get')
    expect(completed.res.statusCode).toBe(200)
  })

  test('Should never log the query string, because it can hold search words', async () => {
    await logsFor(`/data-assets?q=${fakeSearchWords}&page=2`)

    const output = lines.join('')
    expect(output).not.toContain(fakeSearchWords)
    expect(output).not.toContain('page=2')
    expect(output).not.toContain('"query"')
    expect(output).not.toContain('?q=')
  })

  test('Should never log the query string on lines a handler writes either', async () => {
    const entries = await logsFor(
      `/logs-from-the-handler?name=${fakeName}&email=fake@example.gov.uk`
    )

    expect(entries.length).toBeGreaterThanOrEqual(2)
    expect(lines.join('')).not.toContain(fakeName)
    expect(lines.join('')).not.toContain('fake@example.gov.uk')
    expect(
      entries.every((entry) => entry.req.url === '/logs-from-the-handler')
    ).toBe(true)
  })

  test('Should keep the rest of what it logged, such as the request ID and headers', async () => {
    const entries = await logsFor('/data-assets?q=fake')
    const { req } = entries.find((entry) => entry.res)

    expect(req.id).toEqual(expect.any(String))
    expect(req.headers).toEqual(expect.any(Object))
    expect(req.remoteAddress).toBeDefined()
  })

  test('Should log a request that failed without its error message, with a fixed message and the code', async () => {
    const entries = await logsFor('/fails')

    expect(lines.join('')).not.toContain(fakeToken)
    expect(lines.join('')).not.toContain(fakeName)
    expect(entries.map((entry) => entry.msg)).toContain(
      'The request failed (code: invalid_grant)'
    )
    expect(entries.find((entry) => entry.err).err).toMatchObject({
      type: 'Error',
      code: 'invalid_grant'
    })
  })

  test('Should clean the messages @defra/hapi-auth-oidc logs through request.logger', async () => {
    const entries = await logsFor('/logs-library-messages')

    expect(lines.join('')).not.toContain(fakeToken)
    expect(lines.join('')).not.toContain(fakeName)
    expect(entries.map((entry) => entry.msg)).toEqual(
      expect.arrayContaining([
        'Token expiring, attempting to refresh',
        'Post login failed: the sign-in response was not accepted'
      ])
    )
  })

  test.each([
    ['static files', '/public/app.css'],
    ['the favicon', '/favicon.ico']
  ])('Should not log %s', async (_name, url) => {
    const entries = await logsFor(url)

    expect(entries).toEqual([])
  })
})
