import { mkdirSync } from 'node:fs'

import { statusCodes } from '#/server/common/constants/status-codes.js'
import { createServer } from '#/server/server.js'
import { createBrowser } from '#/test-helpers/browser.js'
import { stubBackend } from '#/test-helpers/catalogue-api.js'
import { apiError } from '#/test-helpers/catalogue-stubs.js'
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
  deliveryGroupResource,
  ids,
  listAnswer,
  organisationResource,
  personResource
} from '#/test-helpers/records.js'
import {
  builtStylesheet,
  reflowOutDir,
  writeReflowPage
} from '#/test-helpers/reflow.js'
import {
  bareDistribution,
  dataService,
  distribution,
  distributionsAddress,
  distributionsDocument,
  ids as distributionIds,
  relationshipsOf,
  stubDistributionApi
} from '#/test-helpers/distributions.js'
import {
  informationAssetDocument,
  informationAssetResource,
  stubInformationAssetApi
} from '#/test-helpers/information-assets.js'
import {
  people,
  records,
  responsibilityDocument,
  stubResponsibilityApi
} from '#/test-helpers/responsibility.js'
import {
  addAddress as relatedAddAddress,
  dataAssetAddress as relatedDataAssetAddress,
  ids as relatedIds,
  relatedAddress,
  relatedDocument,
  relationshipResource,
  searchResult,
  stubRelatedApi,
  targetResource,
  webAddressAddress as relatedWebAddressAddress
} from '#/test-helpers/related-resources.js'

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
// A word with nowhere to break, as an email address has none: the hyphens of
// the word above are places a browser can break it
const unbrokenLength = 70
const states = ['DRAFT', 'PUBLISHED', 'DEPRECATED', 'RETIRED']
// Identifiers have no 0, I or L
const identifierEndings = 'ABCDEFGHJKM'
const questions = '/manage/data-assets/DA11115'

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
        'GET /v1/people': () =>
          listAnswer(
            [
              personResource({
                id: ids.person,
                name: `${longTitle} Person`,
                email: `${longWord}@example.gov.uk`
              })
            ],
            {
              path: '/v1/people',
              extra: {
                included: [
                  organisationResource({
                    id: ids.agency,
                    name: `${longTitle} ${longWord}`
                  })
                ]
              }
            }
          ),
        [`GET ${dataAssetPath}`]: () => dataAssetAnswer(document),
        // A change someone else made first, for the page that says so
        [`PATCH ${dataAssetPath}`]: () => apiError(412, 'REVISION_MISMATCH'),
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
      ['review-summary.html', '/manage/data-assets/DA11115/review'],
      // The question pages, a published data asset's, so they have a warning
      ['question-text.html', `${questions}/about/title`],
      ['question-character-count.html', `${questions}/about/description`],
      ['question-radios.html', `${questions}/about/type`],
      ['question-people.html', `${questions}/access-and-provenance/creator`],
      ['question-checkboxes.html', `${questions}/classification/categories`],
      ['question-keywords.html', `${questions}/classification/keywords`],
      ['question-date.html', `${questions}/dates/created`],
      ['question-two-dates.html', `${questions}/dates/valid`],
      ['question-number.html', `${questions}/review/frequency`]
    ]) {
      const { response } = await browser.get(url)
      // A page that failed would be measured too, and fit
      expect(response.statusCode, url).toBe(statusCodes.ok)
      writeReflowPage(file, response)
    }

    // The pages with errors: the error summary, the messages and, for a
    // change someone else made first, the title of its summary
    for (const [file, path, fields] of [
      [
        'question-date-error.html',
        'dates/created',
        { 'creationDate-day': '31', 'creationDate-month': '4' }
      ],
      [
        'question-two-dates-error.html',
        'dates/valid',
        { 'validToDate-day': '1', 'validToDate-year': '2026' }
      ],
      [
        'question-keywords-error.html',
        'classification/keywords',
        { keywords: longWord.repeat(5) }
      ],
      // Someone else changed the title first: it says what it is now
      ['question-conflict.html', 'about/title', { titleName: 'Another title' }]
    ]) {
      const { response } = await browser.submit(
        `${questions}/${path}`,
        `${questions}/${path}`,
        { revision: '3', ...fields }
      )
      expect(response.statusCode, file).toBe(statusCodes.badRequest)
      writeReflowPage(file, response)
    }

    expect(builtStylesheet()).toBeDefined()
  })

  test('Should write the pages about distributions', async () => {
    // Long names, descriptions and addresses in every place they can be shown
    // (the cards, the radios and the boxes), with words that have no hyphen to
    // break at: a name, an address and a broker address are each one word
    const unbroken = 'x'.repeat(unbrokenLength)
    const longName = `${longTitle} ${longWord}`
    const document = distributionsDocument({
      state: 'PUBLISHED',
      distributions: [
        distribution({
          id: distributionIds.api,
          attributes: {
            name: longName,
            description: `${longWord} ${longWord}`,
            accessReference: `https://${unbroken}.example.gov.uk/${unbroken}`,
            downloadReference: `https://${unbroken}.example.gov.uk/${unbroken}.csv`,
            versionNumber: unbroken,
            byteSizeQuantity: 2500000
          },
          relationships: relationshipsOf({ service: distributionIds.service })
        }),
        distribution({
          id: distributionIds.stream,
          attributes: {
            name: longName,
            brokerReference: `amqps://${unbroken}.example.gov.uk:5671`,
            topicName: unbroken
          },
          relationships: relationshipsOf({ type: 'EVENT_STREAM' })
        }),
        bareDistribution()
      ]
    })
    document.data.attributes.titleName = longName
    stubDistributionApi({
      document,
      checks: [
        [
          'DISTRIBUTION_LICENCE_REQUIRED',
          `distributions/${distributionIds.bare}/licence`
        ]
      ],
      services: [
        dataService({
          id: distributionIds.service,
          title: longName,
          endpoint: `https://${unbroken}.example.gov.uk/${unbroken}`
        })
      ]
    })
    const browser = createBrowser(server)
    mkdirSync(reflowOutDir, { recursive: true })
    const stream = `${distributionsAddress}/${distributionIds.stream}`
    const api = `${distributionsAddress}/${distributionIds.api}`

    for (const [file, url] of [
      ['distributions-summary.html', distributionsAddress],
      ['distributions-add.html', `${distributionsAddress}/add`],
      ['distributions-name.html', `${api}/name`],
      ['distributions-type.html', `${api}/type`],
      ['distributions-access-method.html', `${api}/access-method`],
      ['distributions-format.html', `${api}/format`],
      ['distributions-authentication.html', `${api}/authentication`],
      ['distributions-licence.html', `${api}/licence`],
      ['distributions-addresses.html', `${stream}/addresses`],
      ['distributions-data-service.html', `${api}/data-service`],
      ['distributions-add-data-service.html', `${api}/add-data-service`],
      ['distributions-version-and-size.html', `${api}/version-and-size`],
      ['distributions-remove.html', `${api}/remove`]
    ]) {
      const { response } = await browser.get(url)
      expect(response.statusCode, url).toBe(statusCodes.ok)
      writeReflowPage(file, response)
    }

    // The pages with errors, with what was typed kept in the boxes
    for (const [file, path, fields] of [
      [
        'distributions-addresses-error.html',
        `${stream}/addresses`,
        {
          accessReference: `ftp://${unbroken}`,
          downloadReference: unbroken,
          brokerReference: `ws://${unbroken}`,
          topicName: ''
        }
      ],
      [
        'distributions-add-data-service-error.html',
        `${api}/add-data-service`,
        { titleName: '', endpointReference: unbroken }
      ],
      [
        'distributions-version-and-size-error.html',
        `${api}/version-and-size`,
        { versionNumber: '', byteSizeQuantity: unbroken }
      ],
      ['distributions-remove-error.html', `${api}/remove`, {}]
    ]) {
      const { response } = await browser.submit(path, path, {
        revision: '3',
        ...fields
      })
      expect(response.statusCode, file).toBe(statusCodes.badRequest)
      writeReflowPage(file, response)
    }
  })

  test('Should write the pages about who is responsible', async () => {
    // Long names, in every place a name or an organisation can be shown (the
    // cards, the table and the radios), and email addresses that are one word
    // with no hyphen to break at
    const unbroken = 'x'.repeat(unbrokenLength)
    const longName = `${longTitle} ${longWord}`
    const document = responsibilityDocument({ state: 'PUBLISHED' })
    document.data.attributes.titleName = longName
    for (const record of document.included) {
      if (record.type === 'people') {
        record.attributes.name = longName
        record.attributes.emailAddressReference = `${unbroken}@example.gov.uk`
      }
      if (record.type === 'organisations') {
        record.attributes.name = longName
      }
    }
    stubResponsibilityApi({
      document,
      registered: [
        personResource({
          id: people.owner,
          name: longName,
          email: `${unbroken}@example.gov.uk`
        }),
        personResource({
          id: people.newcomer,
          name: 'Example Newcomer',
          email: 'other.steward.with.a.longer.name@example.gov.uk'
        })
      ],
      overrides: {
        'GET /v1/organisations': () =>
          listAnswer(
            [organisationResource({ id: ids.agency, name: longName })],
            { path: '/v1/organisations' }
          ),
        'GET /v1/delivery-groups': () =>
          listAnswer(
            [deliveryGroupResource({ id: ids.deliveryGroup, name: longName })],
            { path: '/v1/delivery-groups' }
          )
      }
    })
    const browser = createBrowser(server)
    mkdirSync(reflowOutDir, { recursive: true })
    const stewardId = records.stewardAssignment
    const custodianId = records.custodian
    const responsibility = `${questions}/responsibility`

    for (const [file, url] of [
      ['responsibility-summary.html', responsibility],
      [
        'responsibility-delivery-group.html',
        `${responsibility}/delivery-group`
      ],
      ['responsibility-add-owner.html', `${responsibility}/data-owner/add`],
      ['responsibility-add-steward.html', `${responsibility}/data-steward/add`],
      [
        'responsibility-add-custodian.html',
        `${responsibility}/data-custodian/add`
      ],
      [
        'responsibility-change-owner.html',
        `${responsibility}/change-data-owner`
      ],
      [
        'responsibility-end-assignment.html',
        `${responsibility}/assignments/${stewardId}/end`
      ],
      [
        'responsibility-end-custodian.html',
        `${responsibility}/custodians/${custodianId}/end`
      ],
      [
        'responsibility-withdraw-assignment.html',
        `${responsibility}/assignments/${stewardId}/withdraw`
      ],
      [
        'responsibility-withdraw-custodian.html',
        `${responsibility}/custodians/${custodianId}/withdraw`
      ]
    ]) {
      const { response } = await browser.get(url)
      expect(response.statusCode, url).toBe(statusCodes.ok)
      // The table of previous assignments is in a details component, which is
      // closed until it is opened: the check measures it open
      writeReflowPage(file, {
        payload: response.payload.replace(
          '<details class="govuk-details"',
          '<details class="govuk-details" open'
        )
      })
    }

    // The pages with errors
    for (const [file, path] of [
      ['responsibility-add-owner-error.html', 'data-owner/add'],
      ['responsibility-change-owner-error.html', 'change-data-owner'],
      [
        'responsibility-withdraw-error.html',
        `assignments/${stewardId}/withdraw`
      ]
    ]) {
      const { response } = await browser.submit(
        `${responsibility}/${path}`,
        `${responsibility}/${path}`,
        { revision: '3' }
      )
      expect(response.statusCode, file).toBe(statusCodes.badRequest)
      writeReflowPage(file, response)
    }
  })
  test('Should write the pages about the information asset', async () => {
    // Long names and retention periods in every place they can be shown (the
    // summary, the radios and the boxes), with words that have no hyphen to
    // break at
    const unbroken = 'x'.repeat(unbrokenLength)
    const longName = `${longTitle} ${longWord}`
    const document = informationAssetDocument({ state: 'PUBLISHED' })
    document.data.attributes.titleName = longName
    const record = document.included.find(
      ({ type }) => type === 'informationAssets'
    )
    record.attributes.name = `${longTitle} ${unbroken}`
    record.attributes.retentionPeriodDescription = `${longWord} ${unbroken}`
    stubInformationAssetApi({
      document,
      assets: [
        informationAssetResource({
          name: `${longTitle} ${unbroken}`,
          retention: `${longWord} ${unbroken}`
        })
      ]
    })
    const browser = createBrowser(server)
    mkdirSync(reflowOutDir, { recursive: true })
    const information = `${questions}/information-asset`

    for (const [file, url] of [
      ['information-asset-summary.html', information],
      ['information-asset-choose.html', `${information}/choose`],
      ['information-asset-add.html', `${information}/add`]
    ]) {
      const { response } = await browser.get(url)
      expect(response.statusCode, url).toBe(statusCodes.ok)
      writeReflowPage(file, response)
    }

    // The page with errors, with what was typed kept in the boxes
    const { response } = await browser.submit(
      `${information}/add`,
      `${information}/add`,
      {
        revision: '3',
        name: unbroken.repeat(4),
        retentionPeriodDescription: ''
      }
    )
    expect(response.statusCode).toBe(statusCodes.badRequest)
    writeReflowPage('information-asset-add-error.html', response)
  })

  test('Should write the pages about related resources', async () => {
    // Long titles, identifiers and addresses in every place they can be shown
    // (the summary, the radios of the search and the question), with words
    // that have no hyphen to break at
    const unbroken = 'x'.repeat(unbrokenLength)
    const longName = `${longTitle} ${longWord}`
    const document = relatedDocument({
      state: 'PUBLISHED',
      relationships: [
        relationshipResource({
          id: relatedIds.derived,
          target: 'DA11112',
          description: `${longWord} ${unbroken}`
        }),
        relationshipResource({
          id: relatedIds.external,
          target: `https://${unbroken}.example.gov.uk/${unbroken}`,
          description: unbroken
        }),
        relationshipResource({
          id: relatedIds.insecure,
          type: 'REPLACES',
          target: `http://${unbroken}.example.gov.uk/${unbroken}`
        }),
        relationshipResource({ id: relatedIds.unseen, target: 'DA11115' })
      ],
      targets: [
        targetResource('DA11112', `${longTitle} ${unbroken}`),
        targetResource('DA11115')
      ]
    })
    document.data.attributes.titleName = longName
    const results = Array.from({ length: 11 }, (_, index) =>
      searchResult(
        `DA2111${identifierEndings[index]}`,
        `${longTitle} ${unbroken} ${index + 1}`
      )
    )
    stubRelatedApi({ document, results, total: 23 })
    const browser = createBrowser(server)
    mkdirSync(reflowOutDir, { recursive: true })
    const search = (words) =>
      `${relatedDataAssetAddress}?${new URLSearchParams({ q: words })}`

    for (const [file, url] of [
      ['related-summary.html', relatedAddress],
      ['related-remove.html', `${relatedAddress}/${relatedIds.derived}/remove`],
      ['related-add.html', relatedAddAddress]
    ]) {
      const { response } = await browser.get(url)
      expect(response.statusCode, url).toBe(statusCodes.ok)
      writeReflowPage(file, response)
    }

    // The pages after the first need its answers, as a user gives them
    await browser.post(relatedAddAddress, {
      revision: '3',
      relationshipType: 'DERIVED_FROM',
      isInCatalogue: 'yes'
    })
    for (const [file, url] of [
      ['related-search.html', relatedDataAssetAddress],
      ['related-search-results.html', search('movements')]
    ]) {
      const { response } = await browser.get(url)
      expect(response.statusCode, url).toBe(statusCodes.ok)
      writeReflowPage(file, response)
    }
    stubRelatedApi({ document, results: [] })
    const none = await browser.get(search(unbroken))
    expect(none.response.statusCode).toBe(statusCodes.ok)
    writeReflowPage('related-search-none.html', none.response)
    // More words than are allowed, which are kept in the search box
    const noWords = await browser.get(search(`${unbroken} ${unbroken}`))
    expect(noWords.response.statusCode).toBe(statusCodes.badRequest)
    writeReflowPage('related-search-error.html', noWords.response)

    await browser.post(relatedAddAddress, {
      revision: '3',
      relationshipType: 'DERIVED_FROM',
      isInCatalogue: 'no'
    })
    const web = await browser.get(relatedWebAddressAddress)
    expect(web.response.statusCode).toBe(statusCodes.ok)
    writeReflowPage('related-web-address.html', web.response)

    // The pages with errors, with what was typed kept in the boxes
    const webError = await browser.post(relatedWebAddressAddress, {
      revision: '3',
      targetResourceIdentifier: `http://${unbroken}.example.gov.uk/${unbroken}`,
      description: ''
    })
    expect(webError.response.statusCode).toBe(statusCodes.badRequest)
    writeReflowPage('related-web-address-error.html', webError.response)
    const addError = await browser.post(relatedAddAddress, { revision: '3' })
    expect(addError.response.statusCode).toBe(statusCodes.badRequest)
    writeReflowPage('related-add-error.html', addError.response)
    const removeAddress = `${relatedAddress}/${relatedIds.derived}/remove`
    const removeError = await browser.submit(removeAddress, removeAddress, {
      revision: '3'
    })
    expect(removeError.response.statusCode).toBe(statusCodes.badRequest)
    writeReflowPage('related-remove-error.html', removeError.response)
  })
})
