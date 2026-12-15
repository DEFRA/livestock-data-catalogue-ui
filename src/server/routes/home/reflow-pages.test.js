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

const longName =
  'Livestock Identification and Traceability Movements Between Holdings'
const longWord =
  'a-very-long-unbroken-word-that-must-wrap-at-narrow-widths-and-never-scroll-sideways'
const unbroken = 'x'.repeat(70)
const agencyId = '00000000-0000-4000-8000-000000000001'

describe.skipIf(!reflowOutDir)('The home page, for the 320 px check', () => {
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

  function stubHome(word) {
    stubBackend(
      catalogueHandlers({
        'GET /v1/data-assets': () =>
          dataAssetListAnswer((body) => {
            const [first] = body.data
            body.data = [1, 2, 3, 4, 5].map((number) => {
              const dataAsset = structuredClone(first)
              dataAsset.id = `DA1111${number}`
              dataAsset.attributes.titleName = `${longName} ${word} ${number}`
              dataAsset.attributes.modificationDate = `2026-11-0${number}`
              return dataAsset
            })
            body.meta.total = 12
            body.meta.facets.domain = [
              { value: 'ANIMAL', name: `${longName} ${word}`, count: 1234 },
              { value: 'HOLDING', name: 'Holding', count: 7 }
            ]
            body.meta.facets.organisation = [
              { value: agencyId, name: `${longName} ${word}`, count: 1234 },
              { value: 'x', name: 'Example Agency', count: 7 }
            ]
          })
      })
    )
  }

  test('Should write the page, with names that break at a hyphen and names that cannot break', async () => {
    mkdirSync(reflowOutDir, { recursive: true })

    for (const [file, word] of [
      ['home.html', longWord],
      ['home-unbroken.html', unbroken]
    ]) {
      stubHome(word)
      const { response } = await createBrowser(server).get('/')

      expect(response.statusCode, file).toBe(statusCodes.ok)
      writeReflowPage(file, response)
    }
    expect(builtStylesheet()).toBeDefined()
  })
})
