import { vi } from 'vitest'

import { config } from '#/config/config.js'
import {
  asFetchResponse,
  exampleResponse,
  hasOperation
} from '#/test-helpers/openapi.js'
import {
  backendRequests,
  fetchMock,
  stubBackend
} from '#/test-helpers/catalogue-api.js'
import { createCatalogueApiClient } from './client.js'
import { errorKinds } from './errors.js'
import {
  clearReferenceDataCache,
  dropReferenceList,
  getReferenceList,
  readReferenceListFresh,
  referenceLists
} from './reference-data.js'

function clientFor(accessToken = 'fake-access-token') {
  return createCatalogueApiClient({ auth: { credentials: { accessToken } } })
}

function domainsAnswer(cacheControl = 'public, max-age=300') {
  const { body } = exampleResponse('/v1/domains', 'get', 200)
  return [
    JSON.stringify(body),
    { status: 200, headers: { 'cache-control': cacheControl } }
  ]
}

function stubDomains(cacheControl) {
  stubBackend({ 'GET /v1/domains': () => domainsAnswer(cacheControl) })
}

function errorAnswerOf(status, code) {
  return [
    JSON.stringify({
      errors: [{ status: String(status), ...(code ? { code } : {}) }]
    }),
    { status }
  ]
}

function setCacheSeconds(seconds) {
  const realGet = config.get.bind(config)
  vi.spyOn(config, 'get').mockImplementation((key) =>
    key === 'referenceData.cacheSeconds' ? seconds : realGet(key)
  )
}

describe('#getReferenceList', () => {
  beforeEach(() => {
    clearReferenceDataCache()
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-08T12:00:00Z'))
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  test("Should read a list's values with their code as the ID, and the other attributes", async () => {
    stubDomains()

    const domains = await getReferenceList(clientFor(), 'domains')

    expect(domains).toEqual([
      expect.objectContaining({
        id: 'ANIMAL',
        type: 'domains',
        code: 'ANIMAL',
        name: 'Animal'
      }),
      expect.objectContaining({ id: 'HOLDING', name: 'Holding' })
    ])
  })

  test('Should keep a list for 5 minutes, for every user, so the second call makes no request', async () => {
    stubDomains()

    const first = await getReferenceList(clientFor('fake-token-one'), 'domains')
    vi.setSystemTime(new Date('2026-12-08T12:04:59Z'))
    const second = await getReferenceList(
      clientFor('fake-token-two'),
      'domains'
    )

    expect(backendRequests()).toHaveLength(1)
    expect(second).toBe(first)
  })

  test('Should read the list again after 5 minutes', async () => {
    stubDomains()

    await getReferenceList(clientFor(), 'domains')
    vi.setSystemTime(new Date('2026-12-08T12:05:00Z'))
    await getReferenceList(clientFor(), 'domains')

    expect(backendRequests()).toHaveLength(2)
  })

  test('Should keep each list on its own', async () => {
    stubBackend({
      'GET /v1/domains': () => domainsAnswer(),
      'GET /v1/licences': () => {
        const { body } = exampleResponse('/v1/licences', 'get', 200)
        return [
          JSON.stringify(body),
          { status: 200, headers: { 'cache-control': 'public, max-age=300' } }
        ]
      }
    })

    await getReferenceList(clientFor(), 'domains')
    const licences = await getReferenceList(clientFor(), 'licences')
    await getReferenceList(clientFor(), 'domains')

    expect(licences[0]).toMatchObject({ id: 'OGL', versionNumber: '3.0' })
    expect(backendRequests().map(({ url }) => new URL(url).pathname)).toEqual([
      '/v1/domains',
      '/v1/licences'
    ])
  })

  test('Should keep a list for the shorter of the setting and what the API allows', async () => {
    stubDomains('public, max-age=300')
    setCacheSeconds(60)

    await getReferenceList(clientFor(), 'domains')
    vi.setSystemTime(new Date('2026-12-08T12:00:59Z'))
    await getReferenceList(clientFor(), 'domains')
    vi.setSystemTime(new Date('2026-12-08T12:01:00Z'))
    await getReferenceList(clientFor(), 'domains')

    expect(backendRequests()).toHaveLength(2)
  })

  test('Should keep a list no longer than the API allows', async () => {
    stubDomains('public, max-age=10')

    await getReferenceList(clientFor(), 'domains')
    vi.setSystemTime(new Date('2026-12-08T12:00:10Z'))
    await getReferenceList(clientFor(), 'domains')

    expect(backendRequests()).toHaveLength(2)
  })

  test.each([
    ['no Cache-Control header', ''],
    ['no-store', 'no-store'],
    ['private', 'private, max-age=300'],
    ['public with no max-age', 'public'],
    ['a max-age of 0', 'public, max-age=0'],
    ['a max-age that is not a number', 'public, max-age=soon'],
    ['a negative max-age', 'public, max-age=-5']
  ])('Should not keep a list sent with %s', async (_scenario, cacheControl) => {
    stubDomains(cacheControl)

    await getReferenceList(clientFor(), 'domains')
    await getReferenceList(clientFor(), 'domains')

    expect(backendRequests()).toHaveLength(2)
  })

  test('Should not keep a list sent with no Cache-Control header at all', async () => {
    const { body } = exampleResponse('/v1/domains', 'get', 200)
    stubBackend({
      'GET /v1/domains': () => [JSON.stringify(body), { status: 200 }]
    })

    await getReferenceList(clientFor(), 'domains')
    await getReferenceList(clientFor(), 'domains')

    expect(backendRequests()).toHaveLength(2)
  })

  test('Should read the Cache-Control header whatever its letter case or spacing', async () => {
    stubDomains(' Public ,  Max-Age=300 ')

    await getReferenceList(clientFor(), 'domains')
    await getReferenceList(clientFor(), 'domains')

    expect(backendRequests()).toHaveLength(1)
  })

  test("Should drop a list when asked, so an administrator's new value shows (U23)", async () => {
    stubDomains()

    await getReferenceList(clientFor(), 'domains')
    dropReferenceList('domains')
    await getReferenceList(clientFor(), 'domains')

    expect(backendRequests()).toHaveLength(2)
  })

  test('Should not keep a failure', async () => {
    stubBackend({
      'GET /v1/domains': () => [
        JSON.stringify({ errors: [{ status: '500', code: 'UNEXPECTED' }] }),
        { status: 500 }
      ]
    })

    await expect(
      getReferenceList(clientFor(), 'domains')
    ).rejects.toMatchObject({ kind: errorKinds.unavailable })
    stubDomains()
    await getReferenceList(clientFor(), 'domains')

    expect(backendRequests()).toHaveLength(1)
  })

  test('Should refuse a list that has a value with no name', async () => {
    stubBackend({
      'GET /v1/domains': () => [
        JSON.stringify({
          data: [{ type: 'domains', id: 'ANIMAL', attributes: {} }]
        }),
        { status: 200 }
      ]
    })

    await expect(
      getReferenceList(clientFor(), 'domains')
    ).rejects.toMatchObject({ kind: errorKinds.invalidResponse })
  })

  describe('When users ask for a list that is not kept at the same moment', () => {
    /** A backend that answers each call only when the test lets it */
    function gatedBackend(path = '/v1/domains') {
      const gates = []
      stubBackend({
        [`GET ${path}`]: (request) =>
          new Promise((resolve) => {
            gates.push({
              token: request.headers.get('authorization'),
              open: (answer) => resolve(answer)
            })
          })
      })
      return gates
    }

    async function settle() {
      await vi.advanceTimersByTimeAsync(0)
    }

    test('Should share one fetch, so a cold start makes one call and not one for each user', async () => {
      const gates = gatedBackend()

      const calls = [1, 2, 3].map((user) =>
        getReferenceList(clientFor(`fake-token-${user}`), 'domains')
      )
      await settle()
      gates[0].open(domainsAnswer())
      const results = await Promise.all(calls)

      expect(gates).toHaveLength(1)
      expect(results[1]).toBe(results[0])
      expect(results[2]).toBe(results[0])
      expect(backendRequests()).toHaveLength(1)
    })

    test('Should keep the shared answer for the next callers', async () => {
      const gates = gatedBackend()

      const first = getReferenceList(clientFor(), 'domains')
      await settle()
      gates[0].open(domainsAnswer())
      await first
      await getReferenceList(clientFor(), 'domains')

      expect(backendRequests()).toHaveLength(1)
    })

    test('Should not share a fetch between different lists', async () => {
      const gates = []
      const gated = (path) => () =>
        new Promise((resolve) => {
          gates.push({ path, open: resolve })
        })
      stubBackend({
        'GET /v1/domains': gated('/v1/domains'),
        'GET /v1/licences': gated('/v1/licences')
      })

      const domains = getReferenceList(clientFor(), 'domains')
      const licences = getReferenceList(clientFor(), 'licences')
      await settle()
      const [domainsGate, licencesGate] = gates
      licencesGate.open(
        asFetchResponse(exampleResponse('/v1/licences', 'get', 200))
      )
      domainsGate.open(domainsAnswer())

      expect(gates.map(({ path }) => path)).toEqual([
        '/v1/domains',
        '/v1/licences'
      ])
      expect((await licences)[0].id).toBe('OGL')
      expect((await domains)[0].id).toBe('ANIMAL')
    })

    test('Should let a user whose fetch failed try again, and not keep the failure', async () => {
      const gates = gatedBackend()

      const first = getReferenceList(clientFor('fake-token-one'), 'domains')
      await settle()
      gates[0].open(errorAnswerOf(500, 'UNEXPECTED'))

      await expect(first).rejects.toMatchObject({
        kind: errorKinds.unavailable
      })
      stubDomains()
      await getReferenceList(clientFor('fake-token-two'), 'domains')

      // The stub was replaced, so this counts the second user's own call
      expect(backendRequests()).toHaveLength(1)
    })

    test("Should never give one user another user's refused token: a user who shared a failed fetch asks again with their own token", async () => {
      const gates = gatedBackend()

      const first = getReferenceList(clientFor('fake-token-one'), 'domains')
      const second = getReferenceList(clientFor('fake-token-two'), 'domains')
      await settle()
      gates[0].open(errorAnswerOf(401))
      await expect(first).rejects.toMatchObject({ kind: errorKinds.signIn })
      await settle()

      expect(gates).toHaveLength(2)
      expect(gates[1].token).toBe('Bearer fake-token-two')
      gates[1].open(domainsAnswer())
      await expect(second).resolves.toHaveLength(2)
    })

    test('Should not reuse a fetch that was started before the list was dropped, or keep its answer', async () => {
      const gates = gatedBackend()

      const stale = getReferenceList(clientFor(), 'domains')
      await settle()
      dropReferenceList('domains')
      const fresh = getReferenceList(clientFor(), 'domains')
      await settle()

      expect(gates).toHaveLength(2)
      gates[1].open(domainsAnswer())
      await fresh
      gates[0].open(domainsAnswer())
      await stale

      // Only the fetch started after the drop is kept
      await getReferenceList(clientFor(), 'domains')
      expect(gates).toHaveLength(2)
    })

    test('Should not keep an answer fetched before a drop when nothing newer was kept', async () => {
      const gates = gatedBackend()

      const stale = getReferenceList(clientFor(), 'domains')
      await settle()
      dropReferenceList('domains')
      gates[0].open(domainsAnswer())
      await stale

      const next = getReferenceList(clientFor(), 'domains')
      await settle()

      expect(gates).toHaveLength(2)
      gates[1].open(domainsAnswer())
      await next
    })
  })

  test('Should give a list that nobody can change, because every user shares it', async () => {
    stubDomains()

    const domains = await getReferenceList(clientFor(), 'domains')

    expect(Object.isFrozen(domains)).toBe(true)
    expect(Object.isFrozen(domains[0])).toBe(true)
  })

  test.each([
    'users',
    'toString',
    'constructor',
    '__proto__',
    '/v1/domains',
    undefined
  ])(
    'Should refuse %s, which is not one of the 16 lists, without calling the API',
    async (name) => {
      stubBackend()

      await expect(getReferenceList(clientFor(), name)).rejects.toThrow(
        TypeError
      )
      expect(fetchMock).not.toHaveBeenCalled()
    }
  )
})

describe('#readReferenceListFresh', () => {
  beforeEach(() => {
    clearReferenceDataCache()
    stubDomains()
  })

  test('Should read the list from the API every time, even when the API allows it to be kept', async () => {
    await readReferenceListFresh(clientFor(), 'domains')
    await readReferenceListFresh(clientFor(), 'domains')

    expect(backendRequests()).toHaveLength(2)
  })

  test('Should read the same values as the cached list, with the code as the ID', async () => {
    const fresh = await readReferenceListFresh(clientFor(), 'domains')

    expect(fresh).toEqual([
      expect.objectContaining({ id: 'ANIMAL', code: 'ANIMAL', name: 'Animal' }),
      expect.objectContaining({ id: 'HOLDING', name: 'Holding' })
    ])
  })

  test('Should neither use nor fill the cache every other page shares', async () => {
    await getReferenceList(clientFor(), 'domains')
    await readReferenceListFresh(clientFor(), 'domains')
    await getReferenceList(clientFor(), 'domains')
    expect(backendRequests()).toHaveLength(2)

    clearReferenceDataCache()
    await readReferenceListFresh(clientFor(), 'domains')
    await getReferenceList(clientFor(), 'domains')
    expect(backendRequests()).toHaveLength(4)
  })

  test('Should show a failure, and refuse a name that is not one of the 16 lists, without calling the API', async () => {
    await expect(readReferenceListFresh(clientFor(), 'users')).rejects.toThrow(
      TypeError
    )
    expect(backendRequests()).toHaveLength(0)

    stubBackend({ 'GET /v1/domains': () => errorAnswerOf(500, 'UNEXPECTED') })
    await expect(
      readReferenceListFresh(clientFor(), 'domains')
    ).rejects.toMatchObject({ kind: errorKinds.unavailable })
  })
})

describe('#referenceLists', () => {
  test('Should be the 16 lists', () => {
    expect(Object.keys(referenceLists)).toHaveLength(16)
  })

  test.each(Object.entries(referenceLists))(
    'Should have %s at %s in the pinned contract, sent as a public list the UI may keep',
    (_name, path) => {
      expect(hasOperation(path, 'get')).toBe(true)
      expect(exampleResponse(path, 'get', 200).init.headers).toMatchObject({
        'cache-control': 'public, max-age=300'
      })
    }
  )

  test('Should be read-only', () => {
    expect(Object.isFrozen(referenceLists)).toBe(true)
  })
})
