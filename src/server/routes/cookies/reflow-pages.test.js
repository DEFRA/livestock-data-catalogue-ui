import { mkdirSync } from 'node:fs'

import { statusCodes } from '#/server/common/constants/status-codes.js'
import { createServer } from '#/server/server.js'
import { stubBackend } from '#/test-helpers/catalogue-api.js'
import {
  builtStylesheet,
  reflowOutDir,
  writeReflowPage
} from '#/test-helpers/reflow.js'

/**
 * A manual step, not part of `npm test`: it writes the cookies page, which has
 * a table of 3 columns, as an HTML file linked to the built stylesheet, so a
 * browser can check it at 320 px (WCAG 1.4.10, reflow). It does nothing unless
 * REFLOW_OUT_DIR is set. See "Checking the tables at 320 px" in the README.
 */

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
