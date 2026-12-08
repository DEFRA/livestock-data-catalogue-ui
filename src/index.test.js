import process from 'node:process'
import { vi } from 'vitest'

const mockLogger = vi.hoisted(() => ({ info: vi.fn(), error: vi.fn() }))

vi.mock('#/server/common/helpers/start-server.js', () => ({
  startServer: vi.fn()
}))
vi.mock('#/server/common/helpers/logging/logger.js', () => ({
  createLogger: () => mockLogger
}))

const { startServer } = await import('#/server/common/helpers/start-server.js')

describe('#index (the entry point)', () => {
  let unhandledRejectionHandler
  let startServerCalls
  let originalExitCode

  beforeAll(async () => {
    originalExitCode = process.exitCode

    // Capture the handler rather than adding it to the test run's own
    // process, where a real unhandled rejection would fail the run
    const processOn = vi
      .spyOn(process, 'on')
      .mockImplementation((event, handler) => {
        if (event === 'unhandledRejection') {
          unhandledRejectionHandler = handler
        }
        return process
      })

    await import('./index.js')
    processOn.mockRestore()
    // Read now: the mock's calls are cleared before each test
    startServerCalls = vi.mocked(startServer).mock.calls.length
  })

  afterEach(() => {
    process.exitCode = originalExitCode
  })

  test('Should start the server when the service starts', () => {
    expect(startServerCalls).toBe(1)
  })

  test('Should log an unhandled rejection and make the process exit with a failure code', () => {
    const error = new Error('A promise was rejected and nobody caught it')

    unhandledRejectionHandler(error)

    expect(mockLogger.error).toHaveBeenCalledWith(error)
    expect(process.exitCode).toBe(1)
  })
})
