import { mkdirSync } from 'node:fs'

import { statusCodes } from '#/server/common/constants/status-codes.js'
import { clearReferenceDataCache } from '#/server/common/helpers/catalogue-api/reference-data.js'
import { createServer } from '#/server/server.js'
import { createBrowser } from '#/test-helpers/browser.js'
import { stubBackend } from '#/test-helpers/catalogue-api.js'
import {
  catalogueHandlers,
  dataAssetListAnswer
} from '#/test-helpers/catalogue-stubs.js'
import {
  builtStylesheet,
  reflowOutDir,
  writeReflowPage
} from '#/test-helpers/reflow.js'
import {
  listAnswer,
  organisationResource,
  referenceListAnswer,
  referenceValueResource
} from '#/test-helpers/records.js'

/**
 * A manual step, not part of `npm test`: it writes the search page, with its
 * filters, selected filters and results, as an HTML file linked to the built
 * stylesheet, so a browser can check it at 320 px (WCAG 1.4.10, reflow). It does
 * nothing unless REFLOW_OUT_DIR is set. See "Checking the tables at 320 px" in
 * the README.
 */

const longName =
  'Livestock Identification and Traceability Movements Between Holdings'
// A long word that can break at its hyphens, as the manage pages' tests use for
// a name, and a word with nowhere to break, which is what a person can type
// into the search box
const longWord =
  'a-very-long-unbroken-word-that-must-wrap-at-narrow-widths-and-never-scroll-sideways'
const unbroken = 'x'.repeat(70)
const agencyId = '00000000-0000-4000-8000-000000000001'

describe.skipIf(!reflowOutDir)('The search page, for the 320 px check', () => {
  let server

  beforeAll(async () => {
    server = await createServer()
    await server.initialize()
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  beforeEach(() => {
    clearReferenceDataCache()
  })

  /**
   * Stubs the search with long names, written with a word that can break at its
   * hyphens, or, for `unbroken`, a word that has nowhere to break.
   */
  function stubSearch(word) {
    const name = `${longName} ${word}`
    stubBackend(
      catalogueHandlers({
        'GET /v1/domains': () =>
          referenceListAnswer([
            referenceValueResource('domains', { code: 'ANIMAL', name })
          ]),
        'GET /v1/organisations': () =>
          listAnswer([organisationResource({ id: agencyId, name })], {
            path: '/v1/organisations'
          }),
        'GET /v1/data-assets': () =>
          dataAssetListAnswer((body) => {
            const [first] = body.data
            first.relationships.dataAssetType.data.id = 'MASTER_DATA'
            body.data = [1, 2, 3].map((number) => {
              const dataAsset = structuredClone(first)
              dataAsset.id = `DA1111${number}`
              dataAsset.attributes.titleName = `${name} ${number}`
              dataAsset.attributes.description = `${word} ${word}`
              return dataAsset
            })
            body.meta.total = 23
            body.meta.page.totalPages = 3
            body.meta.facets = {
              dataAssetType: [
                { value: 'MASTER_DATA', name: 'Master Data', count: 3 }
              ],
              domain: [{ value: 'ANIMAL', name, count: 4 }],
              category: [{ value: 'MOVEMENT', name, count: 4 }],
              organisation: [{ value: agencyId, name, count: 5 }],
              deliveryGroup: []
            }
          })
      })
    )
  }

  test('Should write the page, with and without filters chosen, with names that break at a hyphen and names that cannot break', async () => {
    mkdirSync(reflowOutDir, { recursive: true })
    const browser = createBrowser(server)
    const filtered = `&domain=ANIMAL&organisation=${agencyId}&type=MASTER_DATA`

    for (const [file, word, url] of [
      ['search.html', longWord, `/data-assets?q=${unbroken}`],
      [
        'search-filtered.html',
        longWord,
        `/data-assets?q=${unbroken}${filtered}`
      ],
      ['search-unbroken.html', unbroken, `/data-assets?q=${unbroken}`],
      [
        'search-unbroken-filtered.html',
        unbroken,
        `/data-assets?q=${unbroken}${filtered}`
      ]
    ]) {
      stubSearch(word)
      const { response } = await browser.get(url)
      // A page that failed would be measured too, and fit
      expect(response.statusCode, url).toBe(statusCodes.ok)
      writeReflowPage(file, response)
    }
    expect(builtStylesheet()).toBeDefined()
  })
})
