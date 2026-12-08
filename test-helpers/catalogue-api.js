import { vi } from 'vitest'
import createFetchMock from 'vitest-fetch-mock'

import { config } from '#/config/config.js'
import { asFetchResponse, exampleResponse } from './openapi.js'

/**
 * Replaces the catalogue backend at the `fetch` boundary (UD17). Answers come
 * from the examples in the pinned copy of the backend's OpenAPI document, so a
 * test never calls a real backend and the stubbed answers are the backend's own.
 */

export const fetchMock = createFetchMock(vi)
export const fakeAccessToken = 'fake-access-token'
export const backendAddress = new URL(config.get('backendApi.url')).origin
export const jsonApiMediaType = 'application/vnd.api+json'

const fakePersonId = '00000000-0000-4000-8000-000000000201'

/**
 * The answer to GET /v1/me, from the contract's example with the roles and
 * person changed.
 * @param {string[]} [roles]
 * @param {string|null} [personId] - the registered person, or null for none
 * @returns {[string, object]} the arguments of mockResponseOnce
 */
export function meResponse(roles = ['CatalogueUser'], personId = fakePersonId) {
  const example = exampleResponse('/v1/me', 'get', 200)
  example.body.data.attributes.roles = roles
  example.body.data.relationships.person.data = personId
    ? { type: 'people', id: personId }
    : null
  return asFetchResponse(example)
}

/**
 * Answers every call to the backend by method and path, so a test says only
 * what it cares about. GET /v1/me answers as a user with the data steward role
 * unless the test says otherwise. A call nobody stubbed is answered with the
 * contract's 404, so a page that makes it shows the problem page and the test
 * fails.
 * @param {Record<string, (request: Request) => unknown>} [handlers] - keyed by
 * "GET /v1/me"; each returns what fetch mock takes: a string, or [body, init]
 */
export function stubBackend(handlers = {}) {
  fetchMock.enableMocks()
  fetchMock.resetMocks()
  const routes = {
    'GET /v1/me': () => meResponse(['DataSteward']),
    ...handlers
  }

  fetchMock.mockResponse(async (request) => {
    const { pathname } = new URL(request.url)
    const handler = routes[`${request.method} ${pathname}`]
    const answer = handler
      ? await handler(request)
      : asFetchResponse(
          exampleResponse('/v1/data-assets/{dataAssetIdentifier}', 'get', 404)
        )
    const [body, init] = Array.isArray(answer) ? answer : [answer]
    return { body, ...init }
  })
}

/**
 * The requests the backend stub has received, in order.
 * @returns {Request[]}
 */
export function backendRequests() {
  return fetchMock.requests()
}
