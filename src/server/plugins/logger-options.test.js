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
  })
})
