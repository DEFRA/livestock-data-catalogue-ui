import { vi } from 'vitest'

import { config } from '#/config/config.js'
import { errorKinds } from './errors.js'
import {
  backendRequests,
  fakeAccessToken,
  stubBackend
} from '#/test-helpers/catalogue-api.js'
import { recordListAnswer } from '#/test-helpers/catalogue-stubs.js'
import { createCatalogueApiClient } from './client.js'
import {
  clearRecordNamesCache,
  dropRecordNames,
  getRecordNames
} from './record-names.js'

const organisations = '/v1/organisations'
const agencyId = '00000000-0000-4000-8000-000000000001'

function clientFor(accessToken = fakeAccessToken) {
  return createCatalogueApiClient({ auth: { credentials: { accessToken } } })
}

function stubOrganisations(change) {
  stubBackend({
    [`GET ${organisations}`]: () => recordListAnswer(organisations, change)
  })
}

function setCacheSeconds(seconds) {
  const realGet = config.get.bind(config)
  vi.spyOn(config, 'get').mockImplementation((key) =>
    key === 'referenceData.cacheSeconds' ? seconds : realGet(key)
  )
}

describe('#getRecordNames', () => {
  beforeEach(() => {
    clearRecordNamesCache()
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-08T12:00:00Z'))
    stubOrganisations()
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  test('Should give the names of every record in the list, by ID', async () => {
    const names = await getRecordNames(clientFor(), organisations)

    expect(names).toEqual(new Map([[agencyId, 'Example Agency']]))
  })

  test('Should leave out a record with no name', async () => {
    stubOrganisations((body) => {
      body.data.push({ type: 'organisations', id: 'x', attributes: {} })
      body.data.push({ type: 'organisations', id: 'y' })
    })

    const names = await getRecordNames(clientFor(), organisations)

    expect([...names.keys()]).toEqual([agencyId])
  })

  test('Should keep the names for 5 minutes, for every user, so the second call makes no request', async () => {
    await getRecordNames(clientFor('fake-token-one'), organisations)
    vi.setSystemTime(new Date('2026-12-08T12:04:59Z'))
    await getRecordNames(clientFor('fake-token-two'), organisations)

    expect(backendRequests()).toHaveLength(1)
  })

  test('Should read the list again after 5 minutes', async () => {
    await getRecordNames(clientFor(), organisations)
    vi.setSystemTime(new Date('2026-12-08T12:05:00Z'))
    await getRecordNames(clientFor(), organisations)

    expect(backendRequests()).toHaveLength(2)
  })

  test('Should keep the names for the reference data cache time from the settings', async () => {
    setCacheSeconds(60)

    await getRecordNames(clientFor(), organisations)
    vi.setSystemTime(new Date('2026-12-08T12:00:59Z'))
    await getRecordNames(clientFor(), organisations)
    vi.setSystemTime(new Date('2026-12-08T12:01:00Z'))
    await getRecordNames(clientFor(), organisations)

    expect(backendRequests()).toHaveLength(2)
  })

  test('Should read the list to the end of its pages once, not once for each page seen later', async () => {
    stubBackend({
      [`GET ${organisations}`]: (request) =>
        recordListAnswer(organisations, (body) => {
          const page =
            new URL(request.url).searchParams.get('page[number]') ?? '1'
          body.data[0].id = `00000000-0000-4000-8000-00000000000${page}`
          body.data[0].attributes.name = `Agency ${page}`
          body.links.next =
            page === '2'
              ? null
              : `${organisations}?page%5Bnumber%5D=2&page%5Bsize%5D=100`
        })
    })

    const first = await getRecordNames(clientFor(), organisations)
    await getRecordNames(clientFor(), organisations)

    expect([...first.values()]).toEqual(['Agency 1', 'Agency 2'])
    expect(backendRequests()).toHaveLength(2)
  })

  test('Should keep each list on its own', async () => {
    stubBackend({
      [`GET ${organisations}`]: () => recordListAnswer(organisations),
      'GET /v1/delivery-groups': () => recordListAnswer('/v1/delivery-groups')
    })

    const groups = await getRecordNames(clientFor(), '/v1/delivery-groups')
    const orgs = await getRecordNames(clientFor(), organisations)

    expect([...groups.values()]).toEqual(['Example Delivery Group'])
    expect([...orgs.values()]).toEqual(['Example Agency'])
  })

  test('Should give each caller a copy, so nobody can change what every user shares', async () => {
    const first = await getRecordNames(clientFor(), organisations)
    first.set('x', 'Changed')
    first.delete(agencyId)

    const second = await getRecordNames(clientFor(), organisations)

    expect([...second.entries()]).toEqual([[agencyId, 'Example Agency']])
  })

  test('Should drop the names when asked, so an administrator’s change shows', async () => {
    await getRecordNames(clientFor(), organisations)
    dropRecordNames(organisations)
    await getRecordNames(clientFor(), organisations)

    expect(backendRequests()).toHaveLength(2)
  })

  test('Should not keep a failure', async () => {
    stubBackend({
      [`GET ${organisations}`]: () => [
        JSON.stringify({ errors: [{ status: '500', code: 'UNEXPECTED' }] }),
        { status: 500 }
      ]
    })

    await expect(
      getRecordNames(clientFor(), organisations)
    ).rejects.toMatchObject({ kind: errorKinds.unavailable })
    stubOrganisations()
    await getRecordNames(clientFor(), organisations)

    expect(backendRequests()).toHaveLength(1)
  })

  test.each([
    '/v1/people',
    '/v1/data-assets',
    '/v1/organisations/00000000-0000-4000-8000-000000000001',
    '__proto__',
    undefined
  ])(
    'Should refuse %s, which is not a list of names that is kept, without calling the API',
    async (path) => {
      await expect(getRecordNames(clientFor(), path)).rejects.toThrow(TypeError)
      expect(backendRequests()).toHaveLength(0)
    }
  )

  describe('When users ask at the same moment', () => {
    function gatedBackend() {
      const gates = []
      stubBackend({
        [`GET ${organisations}`]: (request) =>
          new Promise((resolve) => {
            gates.push({
              token: request.headers.get('authorization'),
              open: resolve
            })
          })
      })
      return gates
    }

    const settle = () => vi.advanceTimersByTimeAsync(0)
    const answer = () => recordListAnswer(organisations)

    test('Should share one fetch, so a cold start makes one call and not one for each user', async () => {
      const gates = gatedBackend()

      const calls = [1, 2, 3].map((user) =>
        getRecordNames(clientFor(`fake-token-${user}`), organisations)
      )
      await settle()
      gates[0].open(answer())
      const results = await Promise.all(calls)

      expect(gates).toHaveLength(1)
      expect(results.map((names) => [...names.keys()])).toEqual([
        [agencyId],
        [agencyId],
        [agencyId]
      ])
    })

    test("Should never give one user another user's refused token: a user who shared a failed fetch asks again with their own token", async () => {
      const gates = gatedBackend()

      const first = getRecordNames(clientFor('fake-token-one'), organisations)
      const second = getRecordNames(clientFor('fake-token-two'), organisations)
      await settle()
      gates[0].open([
        JSON.stringify({ errors: [{ status: '401' }] }),
        { status: 401 }
      ])
      await expect(first).rejects.toMatchObject({ kind: errorKinds.signIn })
      await settle()

      expect(gates).toHaveLength(2)
      expect(gates[1].token).toBe('Bearer fake-token-two')
      gates[1].open(answer())
      await expect(second).resolves.toBeInstanceOf(Map)
    })
  })
})
