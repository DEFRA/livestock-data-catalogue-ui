import { Writable } from 'node:stream'
import { pino } from 'pino'
import { vi } from 'vitest'

const mockTracing = vi.hoisted(() => ({ getTraceId: vi.fn() }))

vi.mock('@defra/hapi-tracing', () => mockTracing)

async function loadLoggerOptions(env = {}) {
  for (const [name, value] of Object.entries(env)) {
    vi.stubEnv(name, value)
  }
  vi.resetModules()
  const { loggerOptions } = await import('./logger-options.js')
  return loggerOptions
}

// Logs one entry with the options, and returns what was written
function logOnce(loggerOptions, entry) {
  let written = ''
  const stream = new Writable({
    write(chunk, _encoding, callback) {
      written += chunk
      callback()
    }
  })
  const { transport: _transport, ...options } = loggerOptions

  pino({ ...options, enabled: true }, stream).info(entry, 'A test message')

  return JSON.parse(written)
}

describe('#loggerOptions', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  test('Should not log health checks', async () => {
    const loggerOptions = await loadLoggerOptions()

    expect(loggerOptions.ignorePaths).toEqual(['/health'])
  })

  test('Should be quiet in tests unless logging is turned on', async () => {
    const loggerOptions = await loadLoggerOptions()

    expect(loggerOptions.enabled).toBe(false)
  })

  test('Should print readable logs locally and ECS logs on the platform', async () => {
    const local = await loadLoggerOptions({ LOG_FORMAT: 'pino-pretty' })
    const platform = await loadLoggerOptions({ LOG_FORMAT: 'ecs' })

    expect(local.transport).toEqual({ target: 'pino-pretty' })
    expect(platform.transport).toBeUndefined()
    expect(platform.messageKey).toBe('message')
  })

  describe('The trace ID', () => {
    test('Should be added to each log entry when the request has one', async () => {
      mockTracing.getTraceId.mockReturnValue('fake-trace-id')
      const loggerOptions = await loadLoggerOptions()

      expect(loggerOptions.mixin()).toEqual({ trace: { id: 'fake-trace-id' } })
    })

    test('Should be left out when the request has none', async () => {
      mockTracing.getTraceId.mockReturnValue(undefined)
      const loggerOptions = await loadLoggerOptions()

      expect(loggerOptions.mixin()).toEqual({})
    })
  })

  describe('Errors and library messages', () => {
    const fakeToken = 'eyJfake.token.value'
    const fakeName = 'Fake Person Name'

    // A logger that writes to memory, and a child of it, as request.logger is
    function loggersWith(loggerOptions) {
      const lines = []
      const stream = new Writable({
        write(chunk, _encoding, callback) {
          lines.push(chunk.toString())
          callback()
        }
      })
      const { transport: _transport, ...options } = loggerOptions
      const logger = pino({ ...options, enabled: true, level: 'trace' }, stream)

      return {
        logger: logger.child({ requestId: 'fake-request-id' }),
        output: () => lines.join(''),
        entries: () => lines.map((line) => JSON.parse(line))
      }
    }

    function fakeError() {
      return Object.assign(
        new Error(`AADSTS70008: ${fakeToken} for ${fakeName}`),
        { error: 'invalid_grant' }
      )
    }

    describe.each([
      ['readable logs', 'pino-pretty'],
      ['ECS logs', 'ecs']
    ])('In %s', (_name, format) => {
      test('Should keep an error’s type, code and stack frames, and never its message', async () => {
        const { logger, output } = loggersWith(
          await loadLoggerOptions({ LOG_FORMAT: format })
        )

        logger.error({ err: fakeError() }, 'Something failed')

        expect(output()).not.toContain(fakeToken)
        expect(output()).not.toContain(fakeName)
        expect(output()).not.toContain('AADSTS70008')
        expect(output()).toContain('invalid_grant')
        expect(output()).toContain('Something failed')
        expect(output()).toMatch(/\\n\s+at /)
      })

      test('Should not log the message of an error logged on its own, which pino would use as the message', async () => {
        const { logger, output, entries } = loggersWith(
          await loadLoggerOptions({ LOG_FORMAT: format })
        )

        logger.error(fakeError())

        expect(output()).not.toContain(fakeToken)
        expect(output()).not.toContain(fakeName)
        expect(JSON.stringify(entries()[0])).toContain(
          'An error was logged without its message'
        )
      })

      test('Should not log the message of an error logged with its own message, as the token refresh does', async () => {
        const { logger, output } = loggersWith(
          await loadLoggerOptions({ LOG_FORMAT: format })
        )
        const error = fakeError()

        logger.warn(error, error.message)

        expect(output()).not.toContain(fakeToken)
        expect(output()).not.toContain(fakeName)
      })

      test.each([
        [
          'the token refresh message',
          `Token for user ${fakeName} expiring, attempting to refresh`,
          'Token expiring, attempting to refresh'
        ],
        [
          'the failed sign-in message',
          `Post login failed: invalid_grant - AADSTS70008: ${fakeToken}`,
          'Post login failed: the sign-in response was not accepted'
        ],
        [
          'the failed sign-in start message',
          `PreLogin Federated login failed: ${fakeToken}`,
          'PreLogin Federated login failed: the sign-in request could not be started'
        ]
      ])(
        'Should clean %s from a child logger, as request.logger is',
        async (_message, text, expected) => {
          const { logger, output, entries } = loggersWith(
            await loadLoggerOptions({ LOG_FORMAT: format })
          )

          logger.info(text)
          logger.error({ err: fakeError() }, text)

          expect(output()).not.toContain(fakeToken)
          expect(output()).not.toContain(fakeName)
          expect(entries().map((entry) => entry.message ?? entry.msg)).toEqual([
            expected,
            expected
          ])
        }
      )
    })

    test('Should keep messages that are not the library’s, and the data logged with them', async () => {
      const { logger, entries } = loggersWith(await loadLoggerOptions())

      logger.info({ event: { reference: 'fake-reference' } }, 'A fixed message')

      expect(entries()[0]).toMatchObject({
        msg: 'A fixed message',
        event: { reference: 'fake-reference' },
        requestId: 'fake-request-id'
      })
    })

    test('Should log something that is not an error as an unknown error, never its text', async () => {
      const { logger, output } = loggersWith(await loadLoggerOptions())

      logger.error({ err: `${fakeName} ${fakeToken}` }, 'Something failed')

      expect(output()).not.toContain(fakeToken)
      expect(output()).toContain('unknown')
    })
  })

  describe('Redaction', () => {
    test('Should remove the configured log paths from log entries', async () => {
      const loggerOptions = await loadLoggerOptions({
        LOG_FORMAT: 'pino-pretty',
        LOG_REDACT: 'req.headers.authorization,req.headers.cookie'
      })

      const entry = logOnce(loggerOptions, {
        req: {
          headers: {
            authorization: 'Bearer fake-token',
            cookie: 'fake-cookie=1',
            accept: 'text/html'
          }
        }
      })

      expect(entry.req.headers).toEqual({ accept: 'text/html' })
    })

    test('Should remove the referer header by default in production, because it can hold the address of the page before, with its search words', async () => {
      const loggerOptions = await loadLoggerOptions({
        NODE_ENV: 'production',
        ENVIRONMENT: 'dev',
        ENTRA_TENANT_ID: '00000000-0000-0000-0000-00000000000a',
        ENTRA_CLIENT_ID: '00000000-0000-0000-0000-00000000000b',
        ENTRA_API_CLIENT_ID: '00000000-0000-0000-0000-00000000000c',
        APP_BASE_URL: 'https://livestock-data-catalogue-ui.example',
        SESSION_COOKIE_PASSWORD:
          'fake-cookie-password-that-is-32-characters-plus',
        FEEDBACK_EMAIL: 'team-mailbox@example.gov.uk',
        BACKEND_API_URL:
          'https://livestock-data-catalogue-backend.dev.cdp-int.defra.cloud'
      })

      const entry = logOnce(loggerOptions, {
        req: {
          headers: {
            referer: 'https://fake.example/data-assets?q=fake-search-words',
            accept: 'text/html'
          }
        }
      })

      expect(entry.req.headers).toEqual({ accept: 'text/html' })
    })
  })
})
