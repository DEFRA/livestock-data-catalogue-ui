import { mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'

import { createServer } from '#/server/server.js'
import { administratorHandlers } from '#/test-helpers/admin.js'
import { createBrowser } from '#/test-helpers/browser.js'
import { stubBackend } from '#/test-helpers/catalogue-api.js'
import {
  deliveryGroupResource,
  deliveryGroupsPath,
  ids,
  listAnswer,
  organisationResource,
  personResource,
  referenceListAnswer,
  referenceValueResource
} from '#/test-helpers/records.js'

/**
 * A manual step, not part of `npm test`: it writes the administration lists as
 * HTML files, linked to the built stylesheet, so a browser can check them at
 * 320 px (WCAG 1.4.10, reflow). It does nothing unless REFLOW_OUT_DIR is set.
 * See "Checking the tables at 320 px" in the README.
 */

const outDir = process.env.REFLOW_OUT_DIR
const builtAssets = path.resolve('.public/assets')
const longEmail =
  'a.very.long.first.name.and.surname@environment.example.gov.uk'

function builtStylesheet() {
  return readdirSync(builtAssets).find(
    (file) => file.startsWith('applicationCss-') && file.endsWith('.css')
  )
}

/** The page linked to the built stylesheet, with no script, so it is static */
function asStaticPage(html) {
  return html
    .replace(
      /<link href="[^"]*application\.scss" rel="stylesheet">/,
      `<link href="${path.join(builtAssets, builtStylesheet())}" rel="stylesheet">`
    )
    .replace(/<script[^>]*><\/script>/g, '')
}

describe.skipIf(!outDir)(
  'The administration lists, for the 320 px check',
  () => {
    let server

    beforeAll(async () => {
      server = await createServer()
      await server.initialize()
    })

    afterAll(async () => {
      await server.stop({ timeout: 0 })
    })

    test('Should write the pages', async () => {
      const organisations = Array.from({ length: 10 }, (_, index) =>
        organisationResource({
          id: `00000000-0000-4000-8000-0000000004${String(index).padStart(2, '0')}`,
          name: `Animal and Plant Health Agency, Veterinary Medicines Directorate ${index + 1}`,
          abbreviatedName: `APHA-VMD-EXTRA-LONG-${index + 1}`,
          parent: ids.department
        })
      )
      const people = Array.from({ length: 10 }, (_, index) =>
        personResource({
          id: `00000000-0000-4000-8000-0000000003${String(index).padStart(2, '0')}`,
          name: 'Alexandra Montgomery-Featherstonehaugh',
          email: longEmail,
          organisation: ids.agency
        })
      )
      const deliveryGroups = Array.from({ length: 10 }, (_, index) =>
        deliveryGroupResource({
          id: `00000000-0000-4000-8000-0000000006${String(index).padStart(2, '0')}`,
          name: `Livestock Identification and Traceability Delivery Group ${index + 1}`,
          description:
            'A made-up description with a-very-long-unbroken-word-that-must-wrap-at-narrow-widths-and-never-scroll-sideways',
          organisation: ids.agency
        })
      )
      const jurisdictions = Array.from({ length: 10 }, (_, index) =>
        referenceValueResource('jurisdictions', {
          code: `GB-EXAMPLE-JURISDICTION-WITH-A-LONG-CODE-${index + 1}`,
          name: `Example jurisdiction with a long name that must wrap ${index + 1}`,
          description:
            'A made-up description with a-very-long-unbroken-word-that-must-wrap-at-narrow-widths-and-never-scroll-sideways',
          reference: `https://reference.example.gov.uk/a/very/long/address/that/has/no/spaces/in/it/${index + 1}`
        })
      )
      stubBackend(
        administratorHandlers({
          'GET /v1/jurisdictions': () => referenceListAnswer(jurisdictions),
          'GET /v1/organisations': () => listAnswer(organisations),
          'GET /v1/delivery-groups': () =>
            listAnswer(deliveryGroups, { path: deliveryGroupsPath }),
          'GET /v1/people': () =>
            listAnswer(people, {
              path: '/v1/people',
              extra: {
                included: [
                  organisationResource({
                    id: ids.agency,
                    name: 'Department for Environment, Food and Rural Affairs'
                  })
                ]
              }
            })
        })
      )
      const browser = createBrowser(server)
      mkdirSync(outDir, { recursive: true })

      for (const [file, url] of [
        ['organisations.html', '/admin/organisations'],
        ['delivery-groups.html', '/admin/delivery-groups'],
        ['reference-lists.html', '/admin/reference-lists'],
        ['reference-list.html', '/admin/reference-lists/jurisdictions'],
        [
          'reference-value-form.html',
          '/admin/reference-lists/jurisdictions/add'
        ],
        ['people.html', '/admin/people']
      ]) {
        const { response } = await browser.get(url)
        writeFileSync(path.join(outDir, file), asStaticPage(response.payload))
      }

      expect(builtStylesheet()).toBeDefined()
    })
  }
)
