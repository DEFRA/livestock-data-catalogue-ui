import { vi } from 'vitest'

import { config } from '#/config/config.js'
import { exampleResponse } from '#/test-helpers/openapi.js'
import { createCatalogueApiClient } from './client.js'
import { errorFromResponse } from './errors.js'
import {
  catalogueRoles,
  describeCapabilities,
  loadUserCapabilities
} from './capabilities.js'

const userId = '11111111-1111-1111-1111-111111111111'
const personId = '00000000-0000-4000-8000-000000000201'
const sessionKey = 'userCapabilities'
const now = new Date('2026-12-08T12:00:00Z')

function meBody(roles, person = personId) {
  const { body } = exampleResponse('/v1/me', 'get', 200)
  body.data.attributes.roles = roles
  body.data.relationships.person.data = person
    ? { type: 'people', id: person }
    : null
  return body
}

function fakeRequest({ credentials = { id: userId }, kept, getMe } = {}) {
  const store = new Map(kept ? [[sessionKey, kept]] : [])
  return {
    auth: { credentials },
    yar: {
      get: vi.fn((key) => store.get(key)),
      set: vi.fn((key, value) => store.set(key, value))
    },
    catalogueApi: { get: getMe ?? vi.fn() },
    logger: { warn: vi.fn() },
    store
  }
}

describe('#describeCapabilities', () => {
  test.each([
    [[], { manage: false, create: false, administer: false }],
    [['CatalogueUser'], { manage: false, create: false, administer: false }],
    [['DataSteward'], { manage: true, create: true, administer: false }],
    [['Administrator'], { manage: true, create: false, administer: true }],
    [
      ['DataSteward', 'Administrator'],
      { manage: true, create: true, administer: true }
    ],
    [
      ['CatalogueUser', 'DataSteward', 'Administrator'],
      { manage: true, create: true, administer: true }
    ]
  ])(
    'Should give %j the capabilities %j',
    (roles, { manage, create, administer }) => {
      expect(describeCapabilities(roles)).toMatchObject({
        canManageDataAssets: manage,
        canCreateDataAssets: create,
        canAdministerCatalogue: administer
      })
    }
  )

  test('Should give nothing for the reserved DataOwner role or a role it does not know', () => {
    expect(describeCapabilities(['DataOwner', 'Superuser'])).toEqual({
      roles: [],
      personId: null,
      canManageDataAssets: false,
      canCreateDataAssets: false,
      canAdministerCatalogue: false
    })
  })

  test('Should keep the registered person, or none', () => {
    expect(describeCapabilities(['DataSteward'], personId).personId).toBe(
      personId
    )
    expect(describeCapabilities().personId).toBeNull()
  })

  test('Should name the catalogue roles the backend sends', () => {
    expect(Object.values(catalogueRoles).sort()).toEqual(
      ['Administrator', 'CatalogueUser', 'DataSteward'].sort()
    )
  })
})

describe('#loadUserCapabilities', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(now)
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  test("Should read the user's roles and registered person from GET /v1/me, and keep them in the session for 5 minutes", async () => {
    const request = fakeRequest({
      getMe: vi.fn().mockResolvedValue({ body: meBody(['DataSteward']) })
    })

    const capabilities = await loadUserCapabilities(request)

    expect(request.catalogueApi.get).toHaveBeenCalledWith('/v1/me', {
      schema: expect.anything()
    })
    expect(capabilities).toMatchObject({
      roles: ['DataSteward'],
      personId,
      canCreateDataAssets: true
    })
    expect(request.yar.set).toHaveBeenCalledWith(sessionKey, {
      userId,
      roles: ['DataSteward'],
      personId,
      expiresAt: now.getTime() + 300 * 1000
    })
  })

  test('Should keep nothing but the roles and the person: no name, no email address, no token', async () => {
    const request = fakeRequest({
      getMe: vi.fn().mockResolvedValue({ body: meBody(['Administrator']) })
    })

    await loadUserCapabilities(request)

    expect(Object.keys(request.store.get(sessionKey)).sort()).toEqual([
      'expiresAt',
      'personId',
      'roles',
      'userId'
    ])
  })

  test('Should keep the answer for the time in USER_PERMISSIONS_CACHE_SECONDS', async () => {
    const realGet = config.get.bind(config)
    vi.spyOn(config, 'get').mockImplementation((key) =>
      key === 'userPermissions.cacheSeconds' ? 60 : realGet(key)
    )
    const request = fakeRequest({
      getMe: vi.fn().mockResolvedValue({ body: meBody(['DataSteward']) })
    })

    await loadUserCapabilities(request)

    expect(request.store.get(sessionKey).expiresAt).toBe(
      now.getTime() + 60 * 1000
    )
    vi.restoreAllMocks()
  })

  test('Should keep a user who is not a registered person yet', async () => {
    const request = fakeRequest({
      getMe: vi.fn().mockResolvedValue({ body: meBody(['DataSteward'], null) })
    })

    expect((await loadUserCapabilities(request)).personId).toBeNull()
  })

  test('Should make no call while the answer in the session is fresh', async () => {
    const request = fakeRequest({
      kept: {
        userId,
        roles: ['Administrator'],
        personId: null,
        expiresAt: now.getTime() + 1
      }
    })

    const capabilities = await loadUserCapabilities(request)

    expect(capabilities.canAdministerCatalogue).toBe(true)
    expect(request.catalogueApi.get).not.toHaveBeenCalled()
    expect(request.yar.set).not.toHaveBeenCalled()
  })

  test.each([
    [
      'it has expired',
      {
        userId,
        roles: ['Administrator'],
        personId: null,
        expiresAt: now.getTime()
      }
    ],
    [
      'it is for another user',
      {
        userId: '22222222-2222-2222-2222-222222222222',
        roles: ['Administrator'],
        personId: null,
        expiresAt: now.getTime() + 1000
      }
    ],
    [
      'it has no roles',
      { userId, personId: null, expiresAt: now.getTime() + 1000 }
    ],
    ['it has no time', { userId, roles: ['Administrator'], personId: null }]
  ])(
    'Should ask the backend again when the answer in the session %s',
    async (_scenario, kept) => {
      const request = fakeRequest({
        kept,
        getMe: vi.fn().mockResolvedValue({ body: meBody(['CatalogueUser']) })
      })

      const capabilities = await loadUserCapabilities(request)

      expect(request.catalogueApi.get).toHaveBeenCalledTimes(1)
      expect(capabilities.canAdministerCatalogue).toBe(false)
    }
  )

  test.each([
    ['no user ID', { accessToken: 'fake' }],
    ['no credentials', null]
  ])(
    'Should not keep or trust an answer for a session with %s, because it could not be tied to the user',
    async (_scenario, credentials) => {
      const request = fakeRequest({
        credentials,
        kept: {
          roles: ['Administrator'],
          personId: null,
          expiresAt: now.getTime() + 1000
        },
        getMe: vi.fn().mockResolvedValue({ body: meBody(['CatalogueUser']) })
      })

      const capabilities = await loadUserCapabilities(request)

      expect(request.catalogueApi.get).toHaveBeenCalledTimes(1)
      expect(capabilities.canAdministerCatalogue).toBe(false)
      expect(request.yar.set).not.toHaveBeenCalled()
    }
  )

  test('Should refuse a user the API says has no catalogue role, and log a security event', async () => {
    const forbidden = errorFromResponse(403, 'GET', [{ code: 'FORBIDDEN' }])
    const request = fakeRequest({ getMe: vi.fn().mockRejectedValue(forbidden) })

    await expect(loadUserCapabilities(request)).rejects.toMatchObject({
      isBoom: true,
      output: { statusCode: 403 }
    })
    expect(request.logger.warn).toHaveBeenCalledWith(
      expect.objectContaining({
        event: expect.objectContaining({
          action: 'catalogue-user-has-no-role',
          outcome: 'failure'
        })
      }),
      expect.stringContaining('no catalogue role')
    )
  })

  test('Should keep "no catalogue role" for 60 seconds, so the user\'s next requests make no call and log nothing', async () => {
    const forbidden = errorFromResponse(403, 'GET', [{ code: 'FORBIDDEN' }])
    const request = fakeRequest({ getMe: vi.fn().mockRejectedValue(forbidden) })

    await expect(loadUserCapabilities(request)).rejects.toMatchObject({
      output: { statusCode: 403 }
    })
    expect(request.store.get(sessionKey)).toEqual({
      userId,
      denied: true,
      expiresAt: now.getTime() + 60 * 1000
    })

    vi.setSystemTime(new Date(now.getTime() + 59 * 1000))
    await expect(loadUserCapabilities(request)).rejects.toMatchObject({
      output: { statusCode: 403 }
    })
    await expect(loadUserCapabilities(request)).rejects.toMatchObject({
      output: { statusCode: 403 }
    })

    expect(request.catalogueApi.get).toHaveBeenCalledTimes(1)
    expect(request.logger.warn).toHaveBeenCalledTimes(1)
  })

  test('Should ask again, and log again, once the 60 seconds have passed', async () => {
    const forbidden = errorFromResponse(403, 'GET', [{ code: 'FORBIDDEN' }])
    const request = fakeRequest({ getMe: vi.fn().mockRejectedValue(forbidden) })

    await expect(loadUserCapabilities(request)).rejects.toBeDefined()
    vi.setSystemTime(new Date(now.getTime() + 60 * 1000))
    await expect(loadUserCapabilities(request)).rejects.toBeDefined()

    expect(request.catalogueApi.get).toHaveBeenCalledTimes(2)
    expect(request.logger.warn).toHaveBeenCalledTimes(2)
  })

  test('Should give the user their roles once they have been given one, even when a denial was kept', async () => {
    const request = fakeRequest({
      kept: { userId, denied: true, expiresAt: now.getTime() - 1 },
      getMe: vi.fn().mockResolvedValue({ body: meBody(['DataSteward']) })
    })

    const capabilities = await loadUserCapabilities(request)

    expect(capabilities.canCreateDataAssets).toBe(true)
    expect(request.store.get(sessionKey).denied).toBeUndefined()
  })

  test('Should not use a denial kept for another user, or for a session with no user ID', async () => {
    const kept = {
      userId: '22222222-2222-2222-2222-222222222222',
      denied: true,
      expiresAt: now.getTime() + 1000
    }
    const otherUser = fakeRequest({
      kept,
      getMe: vi.fn().mockResolvedValue({ body: meBody(['CatalogueUser']) })
    })
    const noUserId = fakeRequest({
      credentials: { accessToken: 'fake' },
      kept: { ...kept, userId: undefined },
      getMe: vi.fn().mockResolvedValue({ body: meBody(['CatalogueUser']) })
    })

    await expect(loadUserCapabilities(otherUser)).resolves.toBeDefined()
    await expect(loadUserCapabilities(noUserId)).resolves.toBeDefined()
  })

  test('Should not keep a denial for a session with no user ID, because it could not be tied to the user', async () => {
    const forbidden = errorFromResponse(403, 'GET', [{ code: 'FORBIDDEN' }])
    const request = fakeRequest({
      credentials: { accessToken: 'fake' },
      getMe: vi.fn().mockRejectedValue(forbidden)
    })

    await expect(loadUserCapabilities(request)).rejects.toBeDefined()

    expect(request.yar.set).not.toHaveBeenCalled()
  })

  test.each([
    ['a 401', errorFromResponse(401, 'GET', [])],
    ['a 429', errorFromResponse(429, 'GET', [{ code: 'TOO_MANY_REQUESTS' }])],
    ['a 500', errorFromResponse(500, 'GET', [{ code: 'UNEXPECTED' }])],
    ['something that is not an API error', new TypeError('fake')]
  ])(
    'Should pass on %s unchanged, and keep nothing',
    async (_scenario, error) => {
      const request = fakeRequest({ getMe: vi.fn().mockRejectedValue(error) })

      await expect(loadUserCapabilities(request)).rejects.toBe(error)
      expect(request.logger.warn).not.toHaveBeenCalled()
      expect(request.yar.set).not.toHaveBeenCalled()
    }
  )

  test('Should refuse a response that fails its schema, through the real client', async () => {
    const request = fakeRequest()
    request.auth.credentials.accessToken = 'fake-access-token'
    request.catalogueApi = createCatalogueApiClient(request)
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ data: { type: 'signedInUsers' } }), {
        status: 200
      })
    )

    await expect(loadUserCapabilities(request)).rejects.toMatchObject({
      code: 'CATALOGUE_API_INVALID_RESPONSE'
    })
    vi.restoreAllMocks()
  })
})
