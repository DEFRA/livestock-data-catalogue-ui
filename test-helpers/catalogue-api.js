import { vi } from 'vitest'
import createFetchMock from 'vitest-fetch-mock'

import { config } from '#/config/config.js'
import { asFetchResponse, exampleResponse } from './openapi.js'

export const fetchMock = createFetchMock(vi)
export const fakeAccessToken = 'fake-access-token'
export const backendAddress = new URL(config.get('backendApi.url')).origin
export const jsonApiMediaType = 'application/vnd.api+json'

const fakePersonId = '00000000-0000-4000-8000-000000000201'

export function meResponse(roles = ['CatalogueUser'], personId = fakePersonId) {
  const example = exampleResponse('/v1/me', 'get', 200)
  example.body.data.attributes.roles = roles
  example.body.data.relationships.person.data = personId
    ? { type: 'people', id: personId }
    : null
  return asFetchResponse(example)
}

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

export function backendRequests() {
  return fetchMock.requests()
}
