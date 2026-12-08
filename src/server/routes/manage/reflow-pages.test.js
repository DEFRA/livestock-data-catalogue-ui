import { mkdirSync } from 'node:fs'

import { statusCodes } from '#/server/common/constants/status-codes.js'
import { createServer } from '#/server/server.js'
import { createBrowser } from '#/test-helpers/browser.js'
import { stubBackend } from '#/test-helpers/catalogue-api.js'
import {
  checksAnswer,
  checksPath,
  completeDocument,
  dataAssetAnswer,
  dataAssetPath,
  newDraftChecks
} from '#/test-helpers/manage-data-asset.js'
import {
  managedListAnswer,
  managedSummary,
  manageHandlers,
  publicationStatesAnswer
} from '#/test-helpers/manage.js'
import {
  builtStylesheet,
  reflowOutDir,
  writeReflowPage
} from '#/test-helpers/reflow.js'

/**
 * A manual step, not part of `npm test`: it writes the manage pages as HTML
 * files, linked to the built stylesheet, so a browser can check them at 320 px
 * (WCAG 1.4.10, reflow). It does nothing unless REFLOW_OUT_DIR is set. See
 * "Checking the tables at 320 px" in the README.
 */

const longTitle =
  'Livestock Identification and Traceability Movements Between Holdings Data Asset'
const longWord =
  'a-very-long-unbroken-word-that-must-wrap-at-narrow-widths-and-never-scroll-sideways'
const states = ['DRAFT', 'PUBLISHED', 'DEPRECATED', 'RETIRED']
// Identifiers have no 0, I or L
const identifierEndings = 'ABCDEFGHJK'

describe.skipIf(!reflowOutDir)('The manage pages, for the 320 px check', () => {
  let server

  beforeAll(async () => {
    server = await createServer()
    await server.initialize()
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  test('Should write the pages', async () => {
    const dataAssets = Array.from({ length: 10 }, (_, index) =>
      managedSummary({
        identifier: `DA1111${identifierEndings[index]}`,
        title: `${longTitle} ${index + 1}`,
        state: states[index % states.length],
        metadataDate: '2026-11-20',
        nextReviewDate: '2027-11-20'
      })
    )
    // A published data asset, so every page has something to show, with a long
    // title and description that have a word that can't break
    const document = completeDocument({ state: 'PUBLISHED' })
    document.data.attributes.titleName = `${longTitle} ${longWord}`
    document.data.attributes.description = `${longWord} ${longWord}`
    stubBackend(
      manageHandlers({
        'GET /v1/data-assets': () =>
          managedListAnswer(dataAssets, {
            page: 1,
            totalPages: 12,
            total: 120
          }),
        'GET /v1/publication-states': () => publicationStatesAnswer(),
        [`GET ${dataAssetPath}`]: () => dataAssetAnswer(document),
        [`GET ${checksPath}`]: () => checksAnswer(newDraftChecks)
      })
    )
    const browser = createBrowser(server)
    mkdirSync(reflowOutDir, { recursive: true })

    for (const [file, url] of [
      ['your-data-assets.html', '/manage/data-assets'],
      ['create-a-data-asset.html', '/manage/data-assets/create'],
      ['overview.html', '/manage/data-assets/DA11115'],
      ['preview.html', '/manage/data-assets/DA11115/preview'],
      ['section-summary.html', '/manage/data-assets/DA11115/about'],
      ['review-summary.html', '/manage/data-assets/DA11115/review']
    ]) {
      const { response } = await browser.get(url)
      // A page that failed would be measured too, and fit
      expect(response.statusCode, url).toBe(statusCodes.ok)
      writeReflowPage(file, response)
    }

    expect(builtStylesheet()).toBeDefined()
  })
})
