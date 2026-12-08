import { vi } from 'vitest'

import { config } from '#/config/config.js'
import { statusCodes } from '#/server/common/constants/status-codes.js'

const mockVite = vi.hoisted(() => ({ createServer: vi.fn() }))

vi.mock('vite', () => mockVite)

const { createServer } = await import('#/server/server.js')
import { stubBackend } from '#/test-helpers/catalogue-api.js'
import { catalogueHandlers } from '#/test-helpers/catalogue-stubs.js'

const signedInUser = {
  id: '11111111-1111-1111-1111-111111111111',
  displayName: 'Test User',
  accessToken: 'fake-access-token'
}
const viteResponse = 'Served by the Vite development server'

// Stands in for Vite's connect-style middleware: answers for a stylesheet and
// passes everything else on
function fakeViteMiddleware(request, response, next) {
  if (request.url === '/assets/application.css') {
    response.end(viteResponse)
    return
  }
  next()
}

function stubEnvironment({ isTest }) {
  const realGet = config.get.bind(config)
  vi.spyOn(config, 'get').mockImplementation((key) =>
    key === 'isTest' ? isTest : realGet(key)
  )
}

describe('#router', () => {
  beforeEach(() => {
    stubBackend(catalogueHandlers())
  })

  let server

  afterEach(async () => {
    vi.restoreAllMocks()
    await server.stop({ timeout: 0 })
  })

  describe('When running in development', () => {
    beforeEach(async () => {
      mockVite.createServer.mockResolvedValue({
        middlewares: fakeViteMiddleware
      })
      stubEnvironment({ isTest: false })

      server = await createServer()
      await server.initialize()
    })

    test('Should serve assets through the Vite development server', async () => {
      const response = await server.inject({
        method: 'GET',
        url: '/public/assets/application.css',
        auth: { strategy: 'session', credentials: signedInUser }
      })

      expect(response.statusCode).toBe(statusCodes.ok)
      expect(response.payload).toBe(viteResponse)
      expect(mockVite.createServer).toHaveBeenCalledWith(
        expect.objectContaining({ server: { middlewareMode: true } })
      )
    })

    test('Should answer not found when Vite has no such asset', async () => {
      const response = await server.inject({
        method: 'GET',
        url: '/public/assets/no-such-asset.css',
        auth: { strategy: 'session', credentials: signedInUser }
      })

      expect(response.statusCode).toBe(statusCodes.notFound)
    })

    test('Should still serve the pages and the health check', async () => {
      const health = await server.inject({ method: 'GET', url: '/health' })
      const home = await server.inject({
        method: 'GET',
        url: '/',
        auth: { strategy: 'session', credentials: signedInUser }
      })

      expect(health.statusCode).toBe(statusCodes.ok)
      expect(home.statusCode).toBe(statusCodes.ok)
    })
  })

  describe('When running tests or in production', () => {
    beforeEach(async () => {
      stubEnvironment({ isTest: true })

      server = await createServer()
      await server.initialize()
    })

    test('Should serve assets from the built files and never start Vite', async () => {
      const response = await server.inject({
        method: 'GET',
        url: '/public/assets/not-built.css'
      })

      expect(response.statusCode).toBe(statusCodes.notFound)
      expect(mockVite.createServer).not.toHaveBeenCalled()
    })
  })
})
