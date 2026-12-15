import { mkdirSync } from 'node:fs'

import { statusCodes } from '#/server/common/constants/status-codes.js'
import { createServer } from '#/server/server.js'
import { createBrowser } from '#/test-helpers/browser.js'
import { apiError } from '#/test-helpers/catalogue-stubs.js'
import { ids } from '#/test-helpers/data-asset-fixtures.js'
import { identifier } from '#/test-helpers/manage-data-asset.js'
import {
  publishableDocument,
  stubPublishApi
} from '#/test-helpers/publishing.js'
import { reflowOutDir, writeReflowPage } from '#/test-helpers/reflow.js'

const base = `/manage/data-assets/${identifier}`
const longTitle =
  'Livestock Identification and Traceability Movements Between Holdings Data Asset'
const longWord =
  'a-very-long-unbroken-word-that-must-wrap-at-narrow-widths-and-never-scroll-sideways'
const unbrokenLength = 70
const unbroken = 'x'.repeat(unbrokenLength)
const longName = `${longTitle} ${longWord}`

function longDocument() {
  const document = publishableDocument()
  document.data.attributes.titleName = longName
  document.data.attributes.description = `${longWord} ${longWord}`
  for (const record of document.included) {
    if (record.type === 'people') {
      record.attributes.name = longName
      record.attributes.emailAddressReference = `${unbroken}@example.gov.uk`
    }
    if (record.type === 'distributions') {
      record.attributes.name = longName
      record.attributes.accessReference = `https://${unbroken}.example.gov.uk/${unbroken}`
    }
    if (record.type === 'organisations') {
      record.attributes.name = longName
    }
  }
  return document
}

describe.skipIf(!reflowOutDir)(
  'Check and publish, for the 320 px check',
  () => {
    let server

    beforeAll(async () => {
      server = await createServer()
      await server.initialize()
    })

    afterAll(async () => {
      await server.stop({ timeout: 0 })
    })

    function write(file, response, status = statusCodes.ok) {
      expect(response.statusCode, file).toBe(status)
      writeReflowPage(file, response)
    }

    test('Should write the pages', async () => {
      mkdirSync(reflowOutDir, { recursive: true })

      const state = stubPublishApi({
        document: longDocument(),
        checks: [
          [
            'DISTRIBUTION_LICENCE_REQUIRED',
            `distributions/${ids.apiDistribution}/licence`
          ],
          [
            'DISTRIBUTION_REFERENCE_INVALID',
            `distributions/${ids.streamDistribution}/accessReference`
          ],
          ['A_NEW_CHECK', unbroken],
          ['CATEGORY_REQUIRED', 'categories']
        ]
      })
      const browser = createBrowser(server)
      const outstanding = await browser.get(`${base}/publish`)
      write('publish-outstanding.html', outstanding.response)

      state.checks = []
      state.recommendations = [['DATA_CUSTODIAN_RECOMMENDED', 'custodians']]
      const ready = await browser.get(`${base}/publish`)
      write('publish-ready.html', ready.response)

      state.post = () => {
        return apiError(412, 'REVISION_MISMATCH')
      }
      const conflict = await browser.post(`${base}/publish`, { revision: '3' })
      write('publish-conflict.html', conflict.response, statusCodes.badRequest)

      state.post = () => apiError(409, 'INVALID_STATE_CHANGE')
      const refused = await browser.post(`${base}/publish`, { revision: '3' })
      write('publish-refused.html', refused.response, statusCodes.conflict)

      state.post = undefined
      await browser.post(`${base}/publish`, { revision: '3' })
      state.document.data.attributes.titleName = longName
      const published = await browser.get(`${base}/published`)
      write('published.html', published.response)
    })
  }
)
