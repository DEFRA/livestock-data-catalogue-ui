import {
  backendRequests,
  fakeAccessToken,
  stubBackend
} from '#/test-helpers/catalogue-api.js'
import {
  catalogueHandlers,
  recordListAnswer
} from '#/test-helpers/catalogue-stubs.js'
import { createCatalogueApiClient } from '#/server/common/helpers/catalogue-api/client.js'
import { clearReferenceDataCache } from '#/server/common/helpers/catalogue-api/reference-data.js'
import { nameMap, recordNames, referenceNames } from './names.js'

const client = createCatalogueApiClient({
  auth: { credentials: { accessToken: fakeAccessToken } }
})

describe('#nameMap', () => {
  test('Should map each record to its name, leaving out one with no name', () => {
    expect(
      nameMap([
        { id: 'ANIMAL', name: 'Animal' },
        { id: 'HOLDING', name: 'Holding' },
        { id: 'NO_NAME' },
        { id: 'NOT_TEXT', name: 5 }
      ])
    ).toEqual(
      new Map([
        ['ANIMAL', 'Animal'],
        ['HOLDING', 'Holding']
      ])
    )
  })
})

describe('#referenceNames', () => {
  beforeEach(() => {
    clearReferenceDataCache()
    stubBackend(catalogueHandlers())
  })

  test('Should give the names of a reference list by code', async () => {
    const names = await referenceNames(client, 'domains')

    expect(names.get('ANIMAL')).toBe('Animal')
    expect(names.get('HOLDING')).toBe('Holding')
  })

  test('Should read a list once, because reference lists are kept for 5 minutes', async () => {
    await referenceNames(client, 'domains')
    await referenceNames(client, 'domains')

    expect(
      backendRequests().filter(({ url }) => url.endsWith('/v1/domains'))
    ).toHaveLength(1)
  })
})

describe('#recordNames', () => {
  beforeEach(() => {
    clearReferenceDataCache()
  })

  test('Should give the names of every record in a paged list, by ID', async () => {
    stubBackend(
      catalogueHandlers({
        'GET /v1/organisations': () => recordListAnswer('/v1/organisations')
      })
    )

    const names = await recordNames(client, '/v1/organisations')

    expect(names.get('00000000-0000-4000-8000-000000000001')).toBe(
      'Example Agency'
    )
  })
})
