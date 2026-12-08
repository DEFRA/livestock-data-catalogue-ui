import { createServer } from '#/server/server.js'
import { statusCodes } from '#/server/common/constants/status-codes.js'
import { stubBackend } from '#/test-helpers/catalogue-api.js'

const signedInUser = {
  id: '11111111-1111-1111-1111-111111111111',
  displayName: 'Test User',
  accessToken: 'fake-access-token'
}

describe('#homeController', () => {
  beforeEach(() => {
    stubBackend()
  })

  let server

  beforeAll(async () => {
    server = await createServer()
    await server.initialize()
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  test('Should provide expected response', async () => {
    const { result, statusCode } = await server.inject({
      method: 'GET',
      url: '/',
      auth: { strategy: 'session', credentials: signedInUser }
    })

    expect(result).toEqual(
      expect.stringContaining('<title>Livestock Data Catalogue</title>')
    )
    expect(statusCode).toBe(statusCodes.ok)
  })
})
