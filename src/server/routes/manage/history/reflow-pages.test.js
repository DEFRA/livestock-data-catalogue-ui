import { mkdirSync } from 'node:fs'

import { statusCodes } from '#/server/common/constants/status-codes.js'
import { createServer } from '#/server/server.js'
import { createBrowser } from '#/test-helpers/browser.js'
import {
  changeEntry,
  historyAddress,
  stubHistoryApi
} from '#/test-helpers/history.js'
import { completeDocument } from '#/test-helpers/manage-data-asset.js'
import { reflowOutDir, writeReflowPage } from '#/test-helpers/reflow.js'

/**
 * A manual step, not part of `npm test`: it writes the change history as HTML
 * files, linked to the built stylesheet, so a browser can check it at 320 px
 * (WCAG 1.4.10, reflow). It does nothing unless REFLOW_OUT_DIR is set. See
 * "Checking the tables at 320 px" in the README.
 */

const longTitle =
  'Livestock Identification and Traceability Movements Between Holdings Data Asset'
const longWord =
  'a-very-long-unbroken-word-that-must-wrap-at-narrow-widths-and-never-scroll-sideways'
// A word with nowhere to break, as a name or an address can have none
const unbrokenLength = 70
const unbroken = 'x'.repeat(unbrokenLength)

/** Entries with long names, words that can't break, long values and a list */
function longEntries() {
  return [
    changeEntry({
      number: 3,
      name: `${longTitle} ${unbroken}`,
      role: 'CATALOGUE_ADMINISTRATOR',
      attributes: [
        {
          attributeName: 'description',
          previousValue: `${unbroken} `.repeat(3),
          newValue: `${longWord} `.repeat(3)
        },
        {
          attributeName: 'categories',
          previousValue: [unbroken, longWord],
          newValue: [unbroken]
        }
      ],
      items: [
        {
          memberName: 'distributions',
          changeKindCode: 'REMOVED',
          itemName: `${longTitle} ${unbroken}`
        },
        {
          memberName: 'dataAssetRelationships',
          changeKindCode: 'ADDED',
          itemName: `Replaced by https://${unbroken}.example.gov.uk/${unbroken}`
        }
      ]
    }),
    changeEntry({
      number: 2,
      code: 'PUBLISHED',
      name: null,
      status: 'unavailable'
    }),
    changeEntry({ number: 1, code: 'CREATED', name: null, status: 'notFound' })
  ]
}

describe.skipIf(!reflowOutDir)('Change history, for the 320 px check', () => {
  let server

  beforeAll(async () => {
    server = await createServer()
    await server.initialize()
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  test('Should write the change history, with long names and values, on the first of 3 pages', async () => {
    const document = completeDocument({ state: 'PUBLISHED' })
    document.data.attributes.titleName = `${longTitle} ${longWord}`
    stubHistoryApi({ document, entries: longEntries(), totalPages: 3 })
    mkdirSync(reflowOutDir, { recursive: true })

    const { response } = await createBrowser(server).get(historyAddress)

    // A page that failed would be measured too, and fit
    expect(response.statusCode).toBe(statusCodes.ok)
    writeReflowPage('change-history.html', response)
  })

  test('Should write the change history with nothing to show', async () => {
    stubHistoryApi({ entries: [] })
    mkdirSync(reflowOutDir, { recursive: true })

    const { response } = await createBrowser(server).get(historyAddress)

    expect(response.statusCode).toBe(statusCodes.ok)
    writeReflowPage('change-history-empty.html', response)
  })
})
