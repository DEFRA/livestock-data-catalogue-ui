import { referenceLists } from '#/server/common/helpers/catalogue-api/reference-data.js'
import { jsonApiMediaType } from './catalogue-api.js'
import { asFetchResponse, exampleResponse } from './openapi.js'

export const dataAssetsPath = '/v1/data-assets'
export const dataAssetPath = '/v1/data-assets/{dataAssetIdentifier}'

export function referenceListHandlers() {
  return Object.fromEntries(
    Object.values(referenceLists).map((path) => [
      `GET ${path}`,
      () => asFetchResponse(exampleResponse(path, 'get', 200))
    ])
  )
}

export function dataAssetListAnswer(change = () => {}) {
  const example = exampleResponse(dataAssetsPath, 'get', 200)
  change(example.body)
  return asFetchResponse(example)
}

export function recordListAnswer(path, change = () => {}) {
  const example = exampleResponse(path, 'get', 200)
  change(example.body)
  return asFetchResponse(example)
}

export function errorAnswer(path, status, exampleName) {
  return asFetchResponse(exampleResponse(path, 'get', status, exampleName))
}

export function apiError(status, code, headers = {}) {
  return [
    JSON.stringify({ errors: [{ status: String(status), code }] }),
    { status, headers: { 'content-type': jsonApiMediaType, ...headers } }
  ]
}

export function catalogueHandlers(overrides = {}) {
  return {
    ...referenceListHandlers(),
    'GET /v1/organisations': () => recordListAnswer('/v1/organisations'),
    'GET /v1/delivery-groups': () => recordListAnswer('/v1/delivery-groups'),
    [`GET ${dataAssetsPath}`]: () => dataAssetListAnswer(),
    ...overrides
  }
}

export function queryOf(request) {
  return new URL(request.url).searchParams
}
