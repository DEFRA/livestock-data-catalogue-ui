import Joi from 'joi'

import { statusCodes } from '#/server/common/constants/status-codes.js'
import {
  capabilityNeededBy,
  restrictedPlugin,
  restrictedRouteOptions
} from './route-options.js'

const requirement = { method: () => {}, capability: 'canDoIt' }
const maxFormBytes = 16 * 1024

function failAction(options) {
  return options.validate.failAction
}

function failWith(options, source) {
  const request = { logger: { warn: vi.fn() } }
  const error = { output: { payload: { validation: { source } } } }

  try {
    failAction(options)(request, {}, error)
  } catch (thrown) {
    return { thrown, request }
  }
  throw new Error('The failure action should have thrown')
}

describe('#restrictedRouteOptions', () => {
  test('Should mark the route as restricted, with the capability it needs, for the CSRF plugin', () => {
    const options = restrictedRouteOptions(requirement)

    expect(options.plugins).toEqual({
      [restrictedPlugin]: { capability: 'canDoIt' }
    })
  })

  test('Should run the requirement after sign-in, before anything in the request is checked', () => {
    expect(restrictedRouteOptions(requirement).ext.onPostAuth.method).toBe(
      requirement.method
    )
  })

  test('Should read no form for a route that has none', () => {
    const options = restrictedRouteOptions(requirement, {
      params: { id: Joi.string() }
    })

    expect(options.payload).toBeUndefined()
    expect(options.validate.payload).toBeUndefined()
  })

  test('Should read only a form of a bounded size, as form data', () => {
    const options = restrictedRouteOptions(requirement, {
      form: { name: Joi.string().allow('') }
    })

    expect(options.payload).toEqual({
      parse: true,
      allow: 'application/x-www-form-urlencoded',
      maxBytes: maxFormBytes
    })
  })

  test('Should check the parameters, the query and the form it is given, and no others', () => {
    const options = restrictedRouteOptions(requirement, {
      params: { id: Joi.string().required() },
      query: Joi.object({ page: Joi.string() }),
      form: { name: Joi.string().allow('') }
    })

    expect(options.validate.params.validate({ id: 'a' }).error).toBeUndefined()
    expect(options.validate.params.validate({ other: 'a' }).error).toBeDefined()
    expect(options.validate.query.validate({ page: '2' }).error).toBeUndefined()
    expect(
      options.validate.payload.validate({ name: 'a' }).error
    ).toBeUndefined()
    expect(
      options.validate.payload.validate({ name: 'a', extra: 'b' }).error
    ).toBeDefined()
    expect(options.validate.payload.validate(undefined).error).toBeDefined()
  })

  test('Should leave out the checks it is not given', () => {
    const { validate } = restrictedRouteOptions(requirement)

    expect(Object.keys(validate)).toEqual(['failAction'])
  })

  describe('When what was sent is refused', () => {
    test('Should show "Page not found" for an address that is not one of the page', () => {
      const { thrown } = failWith(restrictedRouteOptions(requirement), 'params')

      expect(thrown.output.statusCode).toBe(statusCodes.notFound)
    })

    test('Should show "Page not found" when the error has no details', () => {
      const request = { logger: { warn: vi.fn() } }

      expect(() =>
        failAction(restrictedRouteOptions(requirement))(request, {}, {})
      ).toThrow(
        expect.objectContaining({
          output: expect.objectContaining({ statusCode: statusCodes.notFound })
        })
      )
    })

    test('Should refuse a form with a bad request, and log a security event with no answers', () => {
      const { thrown, request } = failWith(
        restrictedRouteOptions(requirement),
        'payload'
      )

      expect(thrown.output.statusCode).toBe(statusCodes.badRequest)
      expect(request.logger.warn).toHaveBeenCalledTimes(1)
      const [fields, message] = request.logger.warn.mock.calls[0]
      expect(fields.event.action).toBe('form-refused')
      expect(message).toBe(
        'A form was sent with fields the page does not have, or in the wrong shape'
      )
    })
  })
})

describe('#capabilityNeededBy', () => {
  test('Should give the capability a restricted route needs', () => {
    const { plugins } = restrictedRouteOptions(requirement)

    expect(capabilityNeededBy({ route: { settings: { plugins } } })).toBe(
      'canDoIt'
    )
  })

  test('Should give nothing for a route that is not restricted', () => {
    expect(capabilityNeededBy({ route: { settings: {} } })).toBeUndefined()
    expect(
      capabilityNeededBy({ route: { settings: { plugins: {} } } })
    ).toBeUndefined()
  })
})
