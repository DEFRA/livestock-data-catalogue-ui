import { referenceLists } from '#/server/common/helpers/catalogue-api/reference-data.js'
import { jsonApiMediaType } from './catalogue-api.js'
import { asFetchResponse, exampleResponse } from './openapi.js'

/**
 * Stubbed answers for the catalogue pages (UD17), built from the examples in
 * the pinned copy of the backend's OpenAPI document. Pass the handlers to
 * `stubBackend`; each test changes only what it cares about.
 */

export const dataAssetsPath = '/v1/data-assets'
export const dataAssetPath = '/v1/data-assets/{dataAssetIdentifier}'

/**
 * A handler for each of the 16 reference lists, answering the contract's
 * example with the cache headers it documents.
 * @returns {Record<string, () => [string, object]>}
 */
export function referenceListHandlers() {
  return Object.fromEntries(
    Object.values(referenceLists).map((path) => [
      `GET ${path}`,
      () => asFetchResponse(exampleResponse(path, 'get', 200))
    ])
  )
}

/**
 * The contract's example of a search, changed as a test needs.
 * @param {(body: object) => void} [change] - changes the body in place
 * @returns {[string, object]} what a handler returns
 */
export function dataAssetListAnswer(change = () => {}) {
  const example = exampleResponse(dataAssetsPath, 'get', 200)
  change(example.body)
  return asFetchResponse(example)
}

/**
 * The contract's example of a list of records (organisations, delivery
 * groups), changed as a test needs.
 * @param {string} path - such as /v1/organisations
 * @param {(body: object) => void} [change]
 * @returns {[string, object]}
 */
export function recordListAnswer(path, change = () => {}) {
  const example = exampleResponse(path, 'get', 200)
  change(example.body)
  return asFetchResponse(example)
}

/**
 * The contract's error answer for a path and status.
 * @param {string} path
 * @param {string|number} status
 * @param {string} [exampleName]
 * @returns {[string, object]}
 */
export function errorAnswer(path, status, exampleName) {
  return asFetchResponse(exampleResponse(path, 'get', status, exampleName))
}

/**
 * An error answer in the contract's format, for a status the contract has no
 * example for on that path (the contract documents each code, and the shared
 * answers for 429 and 500 have no example body).
 * @param {number} status
 * @param {string} code - an error code such as UNEXPECTED
 * @param {object} [headers] - such as Retry-After
 * @returns {[string, object]}
 */
export function apiError(status, code, headers = {}) {
  return [
    JSON.stringify({ errors: [{ status: String(status), code }] }),
    { status, headers: { 'content-type': jsonApiMediaType, ...headers } }
  ]
}

/**
 * Handlers for everything a catalogue page reads: the reference lists, the
 * organisations and delivery groups, and a search. Anything in `overrides`
 * replaces the default.
 * @param {Record<string, (request: Request) => unknown>} [overrides]
 */
export function catalogueHandlers(overrides = {}) {
  return {
    ...referenceListHandlers(),
    'GET /v1/organisations': () => recordListAnswer('/v1/organisations'),
    'GET /v1/delivery-groups': () => recordListAnswer('/v1/delivery-groups'),
    [`GET ${dataAssetsPath}`]: () => dataAssetListAnswer(),
    ...overrides
  }
}

/**
 * The query a call to the backend was made with.
 * @param {Request} request
 * @returns {URLSearchParams}
 */
export function queryOf(request) {
  return new URL(request.url).searchParams
}
