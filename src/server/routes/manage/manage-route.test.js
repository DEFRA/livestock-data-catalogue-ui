import Joi from 'joi'

import { statusCodes } from '#/server/common/constants/status-codes.js'
import { describeCapabilities } from '#/server/common/helpers/catalogue-api/capabilities.js'
import {
  assertCanAssignRoles,
  assertCanManage,
  assignRolesOptions,
  createOptions,
  dataAssetOptions,
  managerOptions,
  requireAdministrator,
  requireDataSteward,
  requireManager
} from './manage-route.js'

const h = { continue: Symbol('continue') }

function requestFor(roles) {
  return {
    app: { userCapabilities: describeCapabilities(roles) },
    logger: { warn: vi.fn() }
  }
}

function refusedWith(check, request) {
  try {
    check.method(request, h)
  } catch (error) {
    return error
  }
  return null
}

describe('#requireManager', () => {
  test.each([['DataSteward'], ['Administrator']])(
    'Should let a user with the %s role go on',
    (role) => {
      expect(requireManager.method(requestFor([role]), h)).toBe(h.continue)
    }
  )

  test.each([
    ['a catalogue user', ['CatalogueUser']],
    ['the reserved DataOwner role', ['DataOwner']],
    ['no roles', []]
  ])(
    'Should show "Page not found" to %s, and log a security event',
    (_who, roles) => {
      const request = requestFor(roles)

      const error = refusedWith(requireManager, request)

      expect(error.output.statusCode).toBe(statusCodes.notFound)
      expect(request.logger.warn).toHaveBeenCalledTimes(1)
      expect(request.logger.warn.mock.calls[0][0].event.action).toBe(
        'manage-page-refused'
      )
    }
  )

  test('Should show "Page not found" when the user\'s roles have not been read', () => {
    const request = { app: {}, logger: { warn: vi.fn() } }

    expect(refusedWith(requireManager, request).output.statusCode).toBe(
      statusCodes.notFound
    )
  })
})

describe('#requireDataSteward', () => {
  test.each([
    ['a data steward', ['DataSteward']],
    ['someone with both roles', ['DataSteward', 'Administrator']]
  ])('Should let %s go on', (_who, roles) => {
    expect(requireDataSteward.method(requestFor(roles), h)).toBe(h.continue)
  })

  test.each([
    ['an administrator without the DataSteward role', ['Administrator']],
    ['a catalogue user', ['CatalogueUser']]
  ])('Should show "Page not found" to %s', (_who, roles) => {
    const error = refusedWith(requireDataSteward, requestFor(roles))

    expect(error.output.statusCode).toBe(statusCodes.notFound)
  })
})

describe('The options of a route', () => {
  test('Should give a manager route the manager check', () => {
    const options = managerOptions()

    expect(options.ext.onPostAuth.method).toBe(requireManager.method)
    expect(options.plugins.restricted.capability).toBe('canManageDataAssets')
  })

  test('Should give the create route the data steward check', () => {
    const options = createOptions()

    expect(options.ext.onPostAuth.method).toBe(requireDataSteward.method)
    expect(options.plugins.restricted.capability).toBe('canCreateDataAssets')
  })

  test('Should check the identifier of a route about one data asset, and any other parameters', () => {
    const { validate } = dataAssetOptions({
      params: { id: Joi.string().required() }
    })

    expect(
      validate.params.validate({ identifier: 'DA11111', id: 'a' }).error
    ).toBeUndefined()
    expect(
      validate.params.validate({ identifier: 'DA1', id: 'a' }).error
    ).toBeDefined()
    expect(
      validate.params.validate({ identifier: 'DA11111' }).error
    ).toBeDefined()
  })

  test('Should refuse an identifier that is not one before the page is built, as "Page not found"', () => {
    const { validate } = dataAssetOptions()

    expect(
      validate.params.validate({ identifier: 'DA11111' }).error
    ).toBeUndefined()
    expect(
      validate.params.validate({ identifier: 'da11111' }).error
    ).toBeDefined()
    expect(
      validate.params.validate({ identifier: 'DA1111I' }).error
    ).toBeDefined()
  })
})

describe('#requireAdministrator', () => {
  test.each([
    ['a catalogue administrator', ['Administrator']],
    ['someone with both roles', ['DataSteward', 'Administrator']]
  ])('Should let %s go on', (_who, roles) => {
    expect(requireAdministrator.method(requestFor(roles), h)).toBe(h.continue)
  })

  test.each([
    ['a data steward', ['DataSteward']],
    ['a catalogue user', ['CatalogueUser']],
    ['no roles', []]
  ])(
    'Should show "Page not found" to %s, and log a security event',
    (_who, roles) => {
      const request = requestFor(roles)

      const error = refusedWith(requireAdministrator, request)

      expect(error.output.statusCode).toBe(statusCodes.notFound)
      expect(request.logger.warn).toHaveBeenCalledTimes(1)
    }
  )

  test('Should show "Page not found" when the user\'s roles have not been read', () => {
    const request = { app: {}, logger: { warn: vi.fn() } }

    expect(refusedWith(requireAdministrator, request).output.statusCode).toBe(
      statusCodes.notFound
    )
  })

  test('Should give the routes that change who is responsible the administrator check, and the identifier check with their own', () => {
    const options = assignRolesOptions({
      params: { assignmentId: Joi.string().required() }
    })
    const { validate } = assignRolesOptions()

    expect(options.ext.onPostAuth.method).toBe(requireAdministrator.method)
    expect(options.plugins.restricted.capability).toBe('canAdministerCatalogue')
    expect(
      options.validate.params.validate({
        identifier: 'DA11111',
        assignmentId: 'a'
      }).error
    ).toBeUndefined()
    expect(
      options.validate.params.validate({ identifier: 'DA11111' }).error
    ).toBeDefined()
    expect(
      validate.params.validate({ identifier: 'da11111' }).error
    ).toBeDefined()
  })
})

describe('#assertCanAssignRoles', () => {
  function assertFor(data) {
    const request = requestFor(['Administrator'])
    try {
      assertCanAssignRoles(request, { data })
    } catch (error) {
      return { error, request }
    }
    return { error: null, request }
  }

  test('Should let the user go on when the API says they can assign roles on the data asset', () => {
    expect(
      assertFor({ meta: { permissions: { canAssignRoles: true } } }).error
    ).toBeNull()
  })

  test.each([
    [
      'a data asset they cannot',
      { meta: { permissions: { canAssignRoles: false } } }
    ],
    ['no permissions', { meta: {} }],
    ['no meta', {}]
  ])(
    'Should show "Page not found" for %s, and log a security event',
    (_name, data) => {
      const { error, request } = assertFor(data)

      expect(error.output.statusCode).toBe(statusCodes.notFound)
      expect(request.logger.warn).toHaveBeenCalledTimes(1)
    }
  )
})

describe('#assertCanManage', () => {
  function assertFor(data) {
    const request = requestFor(['DataSteward'])
    try {
      assertCanManage(request, { data })
    } catch (error) {
      return { error, request }
    }
    return { error: null, request }
  }

  test('Should let a manager of the data asset go on', () => {
    expect(
      assertFor({ meta: { permissions: { canManage: true } } }).error
    ).toBeNull()
  })

  test.each([
    [
      'a data asset they cannot manage',
      { meta: { permissions: { canManage: false } } }
    ],
    ['no permissions', { meta: {} }],
    ['no meta', {}]
  ])(
    'Should show "Page not found" for %s, and log a security event',
    (_name, data) => {
      const { error, request } = assertFor(data)

      expect(error.output.statusCode).toBe(statusCodes.notFound)
      expect(request.logger.warn).toHaveBeenCalledTimes(1)
    }
  )
})
