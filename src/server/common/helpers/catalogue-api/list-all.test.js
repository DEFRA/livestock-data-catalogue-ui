import { exampleResponse } from '#/test-helpers/openapi.js'
import {
  backendRequests,
  fakeAccessToken,
  stubBackend
} from '#/test-helpers/catalogue-api.js'
import { createCatalogueApiClient } from './client.js'
import { errorKinds } from './errors.js'
import { listAll } from './list-all.js'

const client = createCatalogueApiClient({
  auth: { credentials: { accessToken: fakeAccessToken } }
})
const path = '/v1/organisations'

function page({ number, next, name, included }) {
  const { body } = exampleResponse(path, 'get', 200)
  body.data[0].attributes.name = name
  body.links.next = next
  if (included) {
    body.included = included
  }
  return [JSON.stringify(body), { status: 200 }]
}

async function failureOf(call) {
  try {
    await call()
  } catch (error) {
    return error
  }
  throw new Error('The call did not fail')
}

describe('#listAll', () => {
  test('Should ask for 100 items a page and follow links.next to the end (UD24)', async () => {
    stubBackend({
      [`GET ${path}`]: (request) => {
        const number = new URL(request.url).searchParams.get('page[number]')
        return number === '2'
          ? page({
              name: 'Second',
              next: null,
              included: [{ type: 'a', id: 'b' }]
            })
          : page({
              name: 'First',
              next: `${path}?page%5Bnumber%5D=2&page%5Bsize%5D=100`
            })
      }
    })

    const { data, included } = await listAll(client, path)

    expect(data.map(({ attributes }) => attributes.name)).toEqual([
      'First',
      'Second'
    ])
    expect(included).toEqual([{ type: 'a', id: 'b' }])
    const urls = backendRequests().map(({ url }) => new URL(url))
    expect(urls).toHaveLength(2)
    expect(urls[0].searchParams.get('page[size]')).toBe('100')
    expect(urls[0].searchParams.has('page[number]')).toBe(false)
    expect(urls[1].searchParams.get('page[number]')).toBe('2')
    expect(urls[1].searchParams.get('page[size]')).toBe('100')
  })

  test('Should read one page when there is no next link', async () => {
    stubBackend({
      [`GET ${path}`]: () => page({ name: 'Only', next: null })
    })

    const { data, included } = await listAll(client, path)

    expect(data).toHaveLength(1)
    expect(included).toEqual([])
    expect(backendRequests()).toHaveLength(1)
  })

  test('Should keep the other query parameters on the first call', async () => {
    stubBackend({
      [`GET ${path}`]: () => page({ name: 'Only', next: null })
    })

    await listAll(client, path, { query: { include: 'deliveryGroup' } })

    const { searchParams } = new URL(backendRequests()[0].url)
    expect(searchParams.get('include')).toBe('deliveryGroup')
    expect(searchParams.get('page[size]')).toBe('100')
  })

  test.each([
    ['another list', '/v1/people?page%5Bnumber%5D=2'],
    [
      'another host',
      'https://evil.example/v1/organisations?page%5Bnumber%5D=2'
    ],
    ['a link with no path', '//evil.example/v1/organisations'],
    ['a parent path', '/v1/organisations/../people'],
    ['a deeper path', '/v1/organisations/1']
  ])(
    'Should refuse a next link to %s, so the token goes nowhere else',
    async (_scenario, next) => {
      stubBackend({ [`GET ${path}`]: () => page({ name: 'First', next }) })

      const error = await failureOf(() => listAll(client, path))

      expect(error).toMatchObject({
        kind: errorKinds.invalidResponse,
        problems: ['links.next: not-this-list']
      })
      expect(backendRequests()).toHaveLength(1)
    }
  )

  test('Should stop at 50 pages when the next link never ends', async () => {
    stubBackend({
      [`GET ${path}`]: () =>
        page({ name: 'Again', next: `${path}?page%5Bnumber%5D=2` })
    })

    const error = await failureOf(() => listAll(client, path))

    expect(error).toMatchObject({
      kind: errorKinds.invalidResponse,
      problems: ['links.next: too-many-pages']
    })
    expect(backendRequests()).toHaveLength(50)
  })

  test('Should fail when a later page fails', async () => {
    stubBackend({
      [`GET ${path}`]: (request) =>
        new URL(request.url).searchParams.has('page[number]')
          ? [
              JSON.stringify({
                errors: [{ status: '429', code: 'TOO_MANY_REQUESTS' }]
              }),
              { status: 429 }
            ]
          : page({ name: 'First', next: `${path}?page%5Bnumber%5D=2` })
    })

    const error = await failureOf(() => listAll(client, path))

    expect(error.kind).toBe(errorKinds.tooManyRequests)
  })

  test('Should refuse a page that is not a list', async () => {
    stubBackend({
      [`GET ${path}`]: () => [JSON.stringify({ data: {} }), { status: 200 }]
    })

    const error = await failureOf(() => listAll(client, path))

    expect(error.kind).toBe(errorKinds.invalidResponse)
  })
})
