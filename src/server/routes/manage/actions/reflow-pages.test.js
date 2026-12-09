import { mkdirSync } from 'node:fs'

import { statusCodes } from '#/server/common/constants/status-codes.js'
import { createServer } from '#/server/server.js'
import {
  deleteAddress,
  deprecateAddress,
  lookedUp,
  people,
  peopleAnswer,
  peoplePath,
  refusalAnswer,
  retireAddress,
  reviewAddress,
  searchResult,
  stubActionsApi
} from '#/test-helpers/actions.js'
import { createBrowser } from '#/test-helpers/browser.js'
import { completeDocument } from '#/test-helpers/manage-data-asset.js'
import { personResource } from '#/test-helpers/records.js'
import { dateBoxes } from '#/test-helpers/responsibility.js'
import { reflowOutDir, writeReflowPage } from '#/test-helpers/reflow.js'

/**
 * A manual step, not part of `npm test`: it writes the pages that record a
 * review, deprecate, retire and delete a data asset, and the pages they end on,
 * as HTML files, linked to the built stylesheet, so a browser can check them at
 * 320 px (WCAG 1.4.10, reflow). It does nothing unless REFLOW_OUT_DIR is set.
 * See "Checking the tables at 320 px" in the README.
 */

const longTitle =
  'Livestock Identification and Traceability Movements Between Holdings Data Asset'
const longWord =
  'a-very-long-unbroken-word-that-must-wrap-at-narrow-widths-and-never-scroll-sideways'
// A word with nowhere to break, as an email address has none
const unbrokenLength = 70
const unbroken = 'x'.repeat(unbrokenLength)
const longName = `${longTitle} ${longWord}`
const allowed = '123456789ABCDEFGHJKMNPQRSTUVWXYZ'
const permissions = { canDeprecate: true, canRetire: true, canDelete: true }

/** A document with a long title, wherever it is shown */
function longDocument(state) {
  const document = completeDocument({ state, permissions })
  document.data.attributes.titleName = longName
  return document
}

describe.skipIf(!reflowOutDir)(
  'Review, deprecate, retire and delete, for the 320 px check',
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
      // A page that failed would be measured too, and fit
      expect(response.statusCode, file).toBe(status)
      writeReflowPage(file, response)
    }

    function longPeople() {
      return peopleAnswer(
        [people.first, people.second].map((id, index) =>
          personResource({
            id,
            name: `${longName} ${index}`,
            email: `${unbroken}@example.gov.uk`
          })
        )
      )
    }

    test('Should write the review pages', async () => {
      stubActionsApi({
        document: longDocument('PUBLISHED'),
        overrides: { [`GET ${peoplePath}`]: longPeople }
      })
      mkdirSync(reflowOutDir, { recursive: true })
      const browser = createBrowser(server)

      write('review-record.html', (await browser.get(reviewAddress)).response)
      write(
        'review-record-error.html',
        (
          await browser.post(reviewAddress, {
            revision: '3',
            ...dateBoxes('lastReviewedDate', '31', '2', '2027'),
            lastReviewedBy: '',
            ...dateBoxes('nextReviewDate', '', '', ''),
            approvedBy: 'none'
          })
        ).response,
        statusCodes.badRequest
      )
    })

    test('Should write the pages that deprecate', async () => {
      const results = Array.from({ length: 11 }, (_unused, index) =>
        searchResult(
          `DA2111${allowed[index]}`,
          `${longTitle} ${unbroken} ${index + 1}`
        )
      )
      stubActionsApi({
        document: longDocument('PUBLISHED'),
        results,
        total: 23
      })
      mkdirSync(reflowOutDir, { recursive: true })
      const browser = createBrowser(server)
      const search = (words) =>
        `${deprecateAddress}?${new URLSearchParams({ q: words })}`

      write('deprecate.html', (await browser.get(deprecateAddress)).response)
      write(
        'deprecate-results.html',
        (await browser.get(search('movements'))).response
      )
      write(
        'deprecate-error.html',
        (await browser.get(`${deprecateAddress}?q=`)).response,
        statusCodes.badRequest
      )
      write(
        'deprecate-choose-error.html',
        (
          await browser.post(deprecateAddress, {
            q: 'movements',
            revision: '3'
          })
        ).response,
        statusCodes.badRequest
      )

      stubActionsApi({ document: longDocument('PUBLISHED'), results: [] })
      write(
        'deprecate-none.html',
        (await createBrowser(server).get(search(unbroken))).response
      )
    })

    test('Should write the pages that retire', async () => {
      stubActionsApi({ document: longDocument('PUBLISHED') })
      mkdirSync(reflowOutDir, { recursive: true })
      const browser = createBrowser(server)

      write('retire.html', (await browser.get(retireAddress)).response)
      write(
        'retire-error.html',
        (
          await browser.post(retireAddress, {
            revision: '3',
            ...dateBoxes('deletionDate', '31', '2', '2027')
          })
        ).response,
        statusCodes.badRequest
      )

      stubActionsApi({ document: longDocument('DRAFT') })
      write(
        'retire-draft.html',
        (await createBrowser(server).get(retireAddress)).response
      )
    })

    test('Should write the pages that delete, including the refusal that lists the data assets that link to the draft', async () => {
      stubActionsApi({
        document: longDocument('DRAFT'),
        lookups: {
          DA21111: lookedUp('DA21111', `${longTitle} ${unbroken}`)
        },
        answer: () =>
          refusalAnswer(409, 'DRAFT_IS_LINKED', {
            dataAssetIdentifiers: ['DA21111'],
            otherDataAssetCount: 2
          })
      })
      mkdirSync(reflowOutDir, { recursive: true })
      const browser = createBrowser(server)

      write('delete.html', (await browser.get(deleteAddress)).response)
      write(
        'delete-error.html',
        (await browser.post(deleteAddress, { revision: '3' })).response,
        statusCodes.badRequest
      )
      write(
        'delete-linked.html',
        (
          await browser.post(deleteAddress, {
            revision: '3',
            confirm: 'yes'
          })
        ).response,
        statusCodes.conflict
      )
    })

    test('Should write the pages the actions end on', async () => {
      mkdirSync(reflowOutDir, { recursive: true })
      const results = [searchResult('DA21111', `${longTitle} ${unbroken}`)]

      const state = stubActionsApi({
        document: longDocument('PUBLISHED'),
        results
      })
      const deprecating = createBrowser(server)
      const address = `${deprecateAddress}?q=movements`
      await deprecating.get(address)
      const deprecated = await deprecating.post(deprecateAddress, {
        q: 'movements',
        revision: '3',
        replacement: 'DA21111'
      })
      state.document = longDocument('DEPRECATED')
      write(
        'deprecated.html',
        (await deprecating.get(deprecated.response.headers.location)).response
      )

      const retiring = createBrowser(server)
      await retiring.get(retireAddress)
      const retired = await retiring.post(retireAddress, { revision: '3' })
      state.document = longDocument('RETIRED')
      write(
        'retired.html',
        (await retiring.get(retired.response.headers.location)).response
      )

      const deleting = createBrowser(server)
      state.document = longDocument('DRAFT')
      await deleting.get(deleteAddress)
      const deleted = await deleting.post(deleteAddress, {
        revision: '3',
        confirm: 'yes'
      })
      write(
        'deleted.html',
        (await deleting.get(deleted.response.headers.location)).response
      )
    })
  }
)
