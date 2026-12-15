import { mkdirSync } from 'node:fs'

import { statusCodes } from '#/server/common/constants/status-codes.js'
import { createServer } from '#/server/server.js'
import { stubBackend } from '#/test-helpers/catalogue-api.js'
import {
  builtStylesheet,
  reflowOutDir,
  writeReflowPage
} from '#/test-helpers/reflow.js'

describe.skipIf(!reflowOutDir)('The cookies page, for the 320 px check', () => {
  let server

  beforeAll(async () => {
    server = await createServer()
    await server.initialize()
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  test('Should write the page', async () => {
    stubBackend()
    mkdirSync(reflowOutDir, { recursive: true })

    const response = await server.inject({ method: 'GET', url: '/cookies' })

    expect(response.statusCode).toBe(statusCodes.ok)
    writeReflowPage('cookies.html', response)
    expect(builtStylesheet()).toBeDefined()
  })
})
