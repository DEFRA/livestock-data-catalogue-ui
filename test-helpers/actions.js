import { jsonApiMediaType, stubBackend } from './catalogue-api.js'
import {
  checksAnswer,
  checksPath,
  completeDocument,
  dataAssetAnswer,
  dataAssetPath,
  identifier
} from './manage-data-asset.js'
import { manageHandlers, publicationStatesAnswer } from './manage.js'
import { changedAnswer } from './questions.js'
import {
  ids,
  listAnswer,
  organisationResource,
  personResource
} from './records.js'

/**
 * Data assets and a backend for the pages that record a review, deprecate,
 * retire and delete a data asset (UI-PAGES.md sections 5.13 to 5.16), as a data
 * steward reads them, with every change answered as the API does (UD17). Made-up
 * data only.
 */

export const base = `/manage/data-assets/${identifier}`
export const reviewAddress = `${base}/review/record`
export const deprecateAddress = `${base}/deprecate`
export const retireAddress = `${base}/retire`
export const deleteAddress = `${base}/delete`
export const deprecatedAddress = `${base}/deprecated`
export const retiredAddress = `${base}/retired`
export const deletedAddress = '/manage/data-assets/deleted'
export const dataAssetsPath = '/v1/data-assets'
export const peoplePath = '/v1/people'
export const deprecationsPath = `${dataAssetPath}/deprecations`
export const retirementsPath = `${dataAssetPath}/retirements`

const id = (number) =>
  `00000000-0000-4000-8000-${String(number).padStart(12, '0')}`

export const people = Object.freeze({
  first: id(701),
  second: id(702)
})

const changeId = id(901)

/** What the page can change a data asset's permissions to allow */
export const allActions = Object.freeze({
  canDeprecate: true,
  canRetire: true,
  canDelete: true
})

/** The registered people the pages offer, with their organisation */
export function peopleAnswer(
  everyone = [
    personResource({ id: people.first, name: 'Example Reviewer' }),
    personResource({
      id: people.second,
      name: 'Example Approver',
      email: 'example.approver@example.gov.uk'
    })
  ]
) {
  return listAnswer(everyone, {
    path: peoplePath,
    extra: {
      included: [
        organisationResource({ id: ids.agency, name: 'Example Agency' })
      ]
    }
  })
}

/**
 * The API's answer to deprecating or retiring: the change history entry, with
 * the data asset's new revision.
 * @param {string} changeTypeCode - DEPRECATED or RETIRED
 * @returns {[string, object]}
 */
export function actionAnswer(changeTypeCode) {
  return [
    JSON.stringify({
      data: {
        type: 'dataAssetChanges',
        id: changeId,
        attributes: { changeTypeCode }
      },
      meta: { returnedToDraft: false }
    }),
    {
      status: 201,
      headers: { 'content-type': jsonApiMediaType, etag: '"4"' }
    }
  ]
}

/** The API's answer to deleting a draft: 204, with nothing to say */
export function deletedAnswer() {
  return [undefined, { status: 204 }]
}

/**
 * What the API answers when it refuses with codes, as the contract's error
 * document does.
 * @param {number} status
 * @param {string} code
 * @param {object} [meta]
 * @param {string} [pointer]
 * @returns {[string, object]}
 */
export function refusalAnswer(status, code, meta, pointer) {
  return [
    JSON.stringify({
      errors: [
        {
          status: String(status),
          code,
          ...(pointer ? { source: { pointer } } : {}),
          ...(meta ? { meta } : {})
        }
      ]
    }),
    { status, headers: { 'content-type': jsonApiMediaType } }
  ]
}

/** A data asset as the API's search lists it */
export function searchResult(dataAssetIdentifier, title) {
  return {
    type: 'dataAssets',
    id: dataAssetIdentifier,
    attributes: { titleName: title, description: 'A made-up description' },
    links: { self: `${dataAssetsPath}/${dataAssetIdentifier}` }
  }
}

/**
 * A data asset as the API gives it when asked for by its identifier
 * @param {string} dataAssetIdentifier
 * @param {string} title
 * @param {string} [state]
 */
export function lookedUp(dataAssetIdentifier, title, state = 'PUBLISHED') {
  const body = completeDocument({ state })
  body.data.id = dataAssetIdentifier
  body.data.attributes.titleName = title
  return dataAssetAnswer(body)
}

/**
 * Stubs the backend for the pages that act on a data asset. The state it
 * returns is a plain object a test can change between calls: `state.document` is
 * what GET answers, `state.revision` its ETag, `state.results` what the search
 * finds (with `state.total` matches), `state.requests` every change that was
 * sent, in order, with its method, path, document and `If-Match`, and
 * `state.searches` the queries of the searches.
 * @param {object} [options]
 * @param {object} [options.document] - a draft by default, with every action
 * allowed
 * @param {number} [options.revision]
 * @param {string[]} [options.roles]
 * @param {object[]} [options.results] - what the search finds, from
 * `searchResult`
 * @param {number} [options.total]
 * @param {Record<string, [string, object]>} [options.lookups] - the data
 * assets that can be asked for by their identifier, from `lookedUp`
 * @param {(request: Request, state: object) => unknown} [options.answer] - the
 * answer to every change, for a refusal
 * @param {boolean} [options.returnedToDraft] - for a change to the data asset
 * @param {Record<string, (request: Request) => unknown>} [options.overrides]
 */
export function stubActionsApi({
  document = completeDocument({ state: 'DRAFT', permissions: allActions }),
  revision = 3,
  roles = ['DataSteward'],
  results = [],
  total = results.length,
  lookups = {},
  answer,
  returnedToDraft = false,
  overrides = {}
} = {}) {
  const state = {
    document,
    revision,
    results,
    total,
    requests: [],
    searches: []
  }

  function change(method, path, handle) {
    return [
      `${method} ${path}`,
      async (request) => {
        state.requests.push({
          method,
          path,
          document: method === 'DELETE' ? undefined : await request.json(),
          ifMatch: request.headers.get('if-match')
        })
        return answer ? answer(request, state) : handle()
      }
    ]
  }

  stubBackend(
    manageHandlers(
      {
        [`GET ${dataAssetPath}`]: () =>
          dataAssetAnswer(state.document, state.revision),
        [`GET ${checksPath}`]: () => checksAnswer(),
        'GET /v1/publication-states': () => publicationStatesAnswer(),
        [`GET ${peoplePath}`]: () => peopleAnswer(),
        [`GET ${dataAssetsPath}`]: (request) => {
          state.searches.push(
            Object.fromEntries(new URL(request.url).searchParams)
          )
          return listAnswer(state.results, {
            path: dataAssetsPath,
            total: state.total,
            size: 11
          })
        },
        ...Object.fromEntries(
          Object.entries(lookups).map(([lookedUpIdentifier, found]) => [
            `GET ${dataAssetsPath}/${lookedUpIdentifier}`,
            () => found
          ])
        ),
        ...Object.fromEntries([
          change('PATCH', dataAssetPath, () =>
            changedAnswer(state.document, { returnedToDraft })
          ),
          change('POST', deprecationsPath, () => actionAnswer('DEPRECATED')),
          change('POST', retirementsPath, () => actionAnswer('RETIRED')),
          change('DELETE', dataAssetPath, deletedAnswer)
        ]),
        ...overrides
      },
      { roles }
    )
  )

  return state
}

export { submitForm } from './responsibility.js'
