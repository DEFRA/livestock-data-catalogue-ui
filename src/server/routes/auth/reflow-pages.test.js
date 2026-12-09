import { mkdirSync } from 'node:fs'

import { statusCodes } from '#/server/common/constants/status-codes.js'
import { createServer } from '#/server/server.js'
import { signedInAs } from '#/test-helpers/browser.js'
import { stubBackend } from '#/test-helpers/catalogue-api.js'
import { catalogueHandlers } from '#/test-helpers/catalogue-stubs.js'
import {
  builtStylesheet,
  reflowOutDir,
  writeReflowPage
} from '#/test-helpers/reflow.js'

/**
 * A manual step, not part of `npm test`: it writes the timeout warning, open,
 * on a page for someone who is signed in, and the signed out pages, as HTML
 * files linked to the built stylesheet, so a browser can check them at 320 px
 * (WCAG 1.4.10, reflow). It does nothing unless REFLOW_OUT_DIR is set. See
 * "Checking the tables at 320 px" in the README.
 */

describe.skipIf(!reflowOutDir)(
  'The timeout warning and the signed out pages, for the 320 px check',
  () => {
    let server

    beforeAll(async () => {
      server = await createServer()
      await server.initialize()
    })

    afterAll(async () => {
      await server.stop({ timeout: 0 })
    })

    beforeEach(() => {
      stubBackend(catalogueHandlers())
      mkdirSync(reflowOutDir, { recursive: true })
    })

    test('Should write the warning, open, with the error showing, on a page for someone who is signed in', async () => {
      const response = await server.inject({
        method: 'GET',
        url: '/',
        auth: signedInAs()
      })

      expect(response.statusCode).toBe(statusCodes.ok)
      writeReflowPage('timeout-warning.html', {
        payload: response.payload
          .replace('<dialog ', '<dialog open ')
          .replace(
            /(<p class="govuk-error-message app-timeout-warning__error"[^>]*?) hidden/,
            '$1'
          )
      })
      expect(builtStylesheet()).toBeDefined()
    })

    test('Should write the signed out page', async () => {
      const response = await server.inject({
        method: 'GET',
        url: '/auth/timed-out'
      })

      expect(response.statusCode).toBe(statusCodes.ok)
      writeReflowPage('timed-out.html', response)
    })

    test('Should write the signed out page that says the answer was not saved', async () => {
      const response = await server.inject({
        method: 'POST',
        url: '/manage/data-assets/create'
      })

      expect(response.statusCode).toBe(statusCodes.unauthorized)
      writeReflowPage('timed-out-not-saved.html', response)
    })
  }
)
