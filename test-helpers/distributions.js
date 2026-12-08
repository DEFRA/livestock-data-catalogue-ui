import { jsonApiMediaType, stubBackend } from './catalogue-api.js'
import {
  checksAnswer,
  checksPath,
  completeDocument,
  dataAssetAnswer,
  dataAssetPath,
  identifier
} from './manage-data-asset.js'
import { manageHandlers } from './manage.js'
import { ids as fixtureIds } from './data-asset-fixtures.js'
import { listAnswer } from './records.js'

/**
 * Data assets and a backend for the pages about distributions (UI-PAGES.md
 * section 5.7), as a data steward reads them, with every change answered as the
 * API does: the distribution, the data asset's new revision and
 * `meta.returnedToDraft` (UD17). Made-up data only.
 */

export const base = `/manage/data-assets/${identifier}`
export const distributionsAddress = `${base}/distributions`
export const distributionsPath = `${dataAssetPath}/distributions`
export const dataServicesPath = '/v1/data-services'

const id = (number) =>
  `00000000-0000-4000-8000-${String(number).padStart(12, '0')}`

export const ids = Object.freeze({
  // The complete distribution, delivered by a data service
  api: fixtureIds.apiDistribution,
  // An event stream, which has a broker and a topic
  stream: fixtureIds.streamDistribution,
  // A new distribution, which has only a name
  bare: id(603),
  // What a POST makes
  created: id(699),
  service: fixtureIds.dataService,
  otherService: id(502),
  createdService: id(599)
})

const link = (type, linkedId) => ({ data: { type, id: linkedId } })

/**
 * A distribution as the API sends it.
 * @param {object} options
 * @param {string} options.id
 * @param {object} options.attributes
 * @param {object} [options.relationships]
 */
export function distribution({
  id: distributionId,
  attributes,
  relationships
}) {
  return {
    type: 'distributions',
    id: distributionId,
    attributes,
    relationships: relationships ?? {}
  }
}

/** A distribution with only a name, as it is just after it is added */
export const bareDistribution = () =>
  distribution({
    id: ids.bare,
    attributes: { name: 'Example Bare Distribution' }
  })

/** A data service as the API sends it */
export function dataService({ id: serviceId, title, endpoint }) {
  return {
    type: 'dataServices',
    id: serviceId,
    attributes: { titleName: title, endpointReference: endpoint },
    meta: {
      systemCreatedDateTime: '2026-10-01T09:00:00.000Z',
      systemUpdatedDateTime: '2026-10-01T09:00:00.000Z',
      systemRevisionNumber: 1
    }
  }
}

export const defaultServices = () => [
  dataService({
    id: ids.service,
    title: 'Example Movements Service',
    endpoint: 'https://api.example.gov.uk/'
  }),
  dataService({
    id: ids.otherService,
    title: 'Example Events Service',
    endpoint: 'amqps://events.example.gov.uk'
  })
]

/**
 * A data asset as a manager reads it for the distributions pages. By default it
 * has 2 complete distributions (an API and an event stream), a manager's
 * permissions and the data service of the first.
 * @param {object} [options]
 * @param {string} [options.state] - DRAFT, PUBLISHED, DEPRECATED or RETIRED
 * @param {object} [options.permissions] - `meta.permissions`
 * @param {object[]} [options.distributions] - instead of the 2 complete ones,
 * from `distribution`
 */
export function distributionsDocument({
  state = 'DRAFT',
  permissions,
  distributions
} = {}) {
  const document = completeDocument({ state, permissions })
  if (distributions) {
    document.data.relationships.distributions = {
      data: distributions.map(({ type, id: distributionId }) => ({
        type,
        id: distributionId
      }))
    }
    document.included = [
      ...document.included.filter(({ type }) => type !== 'distributions'),
      ...distributions
    ]
  }
  return document
}

/** The relationships of a complete distribution, from the codes given */
export function relationshipsOf({
  type = 'API',
  accessMethod = 'REST_API',
  format = 'JSON',
  authentication = 'OAUTH2',
  licence = 'OGL',
  service
} = {}) {
  return {
    distributionType: link('distributionTypes', type),
    accessMethod: link('accessMethods', accessMethod),
    distributionFormat: link('distributionFormats', format),
    authenticationMethod: link('authenticationMethods', authentication),
    licence: link('licences', licence),
    ...(service ? { dataService: link('dataServices', service) } : {})
  }
}

function changeAnswer({
  type,
  id: recordId,
  returnedToDraft,
  status,
  revision
}) {
  return [
    JSON.stringify({
      ...(type
        ? { data: { type, id: recordId, attributes: {}, relationships: {} } }
        : {}),
      meta: { returnedToDraft }
    }),
    {
      status,
      headers: { 'content-type': jsonApiMediaType, etag: `"${revision}"` }
    }
  ]
}

function serviceAnswer() {
  return [
    JSON.stringify({
      data: dataService({
        id: ids.createdService,
        title: 'Example New Service',
        endpoint: 'https://new.example.gov.uk'
      })
    }),
    { status: 201, headers: { 'content-type': jsonApiMediaType } }
  ]
}

/**
 * Stubs the backend for the distributions pages. The state it returns is a
 * plain object a test can change between calls: `state.document` is what GET
 * answers, `state.revision` its ETag, `state.checks` the outstanding
 * publication checks, and `state.requests` is every change that was sent, with
 * its document and its `If-Match`.
 * @param {object} [options]
 * @param {object} [options.document] - the data asset
 * @param {number} [options.revision]
 * @param {string[]} [options.roles] - the user's roles: a data steward
 * @param {[string, string][]} [options.checks] - the code and member of each
 * outstanding check
 * @param {object[]} [options.services] - the data services, from `dataService`
 * @param {Record<string, (request: Request) => unknown>} [options.overrides]
 * - replaces any answer
 * @param {(request: Request, state: object) => unknown} [options.answer] - the
 * answer to every change, for a refusal
 * @param {boolean} [options.returnedToDraft]
 */
export function stubDistributionApi({
  document = distributionsDocument(),
  revision = 3,
  roles = ['DataSteward'],
  checks = [],
  services = defaultServices(),
  overrides = {},
  answer,
  returnedToDraft = false
} = {}) {
  const state = { document, revision, checks, requests: [] }

  function change(path, method, handle) {
    return [
      `${method} ${path}`,
      async (request) => {
        const hasBody = method !== 'DELETE'
        state.requests.push({
          method,
          path,
          document: hasBody ? await request.json() : undefined,
          ifMatch: request.headers.get('if-match')
        })
        return answer ? answer(request, state) : handle()
      }
    ]
  }

  const distributionIds = [
    ...document.included
      .filter(({ type }) => type === 'distributions')
      .map((record) => record.id),
    ids.created
  ]
  const itemChanges = distributionIds.flatMap((distributionId) => {
    const path = `${distributionsPath}/${distributionId}`
    return [
      change(path, 'PATCH', () =>
        changeAnswer({
          type: 'distributions',
          id: distributionId,
          returnedToDraft,
          status: 200,
          revision: 4
        })
      ),
      change(path, 'DELETE', () =>
        changeAnswer({ returnedToDraft, status: 200, revision: 4 })
      )
    ]
  })

  stubBackend(
    manageHandlers(
      {
        [`GET ${dataAssetPath}`]: () =>
          dataAssetAnswer(state.document, state.revision),
        [`GET ${checksPath}`]: () => checksAnswer(state.checks),
        [`GET ${dataServicesPath}`]: () =>
          listAnswer(services, { path: dataServicesPath }),
        ...Object.fromEntries([
          change(distributionsPath, 'POST', () =>
            changeAnswer({
              type: 'distributions',
              id: ids.created,
              returnedToDraft,
              status: 201,
              revision: 4
            })
          ),
          change(dataServicesPath, 'POST', serviceAnswer),
          ...itemChanges
        ]),
        ...overrides
      },
      { roles }
    )
  )

  return state
}

// Opening a page and sending its form, and the 3 boxes of a date, are the same
// for every page that changes a data asset
export { dateBoxes, submitForm } from './responsibility.js'
