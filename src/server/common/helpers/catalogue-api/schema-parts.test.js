import Joi from 'joi'

import { openApi } from '#/test-helpers/openapi.js'
import * as adminSchemas from './admin-schemas.js'
import * as changeSchemas from './change-schemas.js'
import * as responseSchemas from './response-schemas.js'
import {
  maxAddressLength,
  maxDescriptionText,
  maxNameLength,
  returnedToDraftMeta
} from './schema-parts.js'

/**
 * The schemas are in several files, and every page imports them from
 * `response-schemas.js`, which re-exports the change and administration
 * documents.
 */

describe('The schemas of the API responses, in several files', () => {
  test.each([
    ['change-schemas.js', changeSchemas],
    ['admin-schemas.js', adminSchemas]
  ])(
    'Should re-export every document of %s from response-schemas.js, unchanged',
    (_file, schemas) => {
      const names = Object.keys(schemas)

      expect(names.length).toBeGreaterThan(4)
      for (const name of names) {
        expect(Joi.isSchema(schemas[name]), name).toBe(true)
        expect(responseSchemas[name], name).toBe(schemas[name])
      }
    }
  )

  test("Should use the contract's limits for a name, a description and an address", () => {
    const { properties } = openApi.components.schemas.DistributionAttributes

    expect(maxNameLength).toBe(properties.name.maxLength)
    expect(maxDescriptionText).toBe(properties.description.maxLength)
    expect(maxAddressLength).toBe(
      openApi.components.schemas.WebAddress.maxLength
    )
  })

  test('Should make every change inside a data asset answer with whether it went back to draft, the data asset change too', () => {
    const answered = (schema, meta) =>
      schema.validate(
        { data: { type: 'distributions', id: 'x' }, meta },
        {
          allowUnknown: true
        }
      ).error === undefined

    expect(
      returnedToDraftMeta.validate({ returnedToDraft: true }).error
    ).toBeUndefined()
    expect(returnedToDraftMeta.validate({}).error).toBeDefined()
    expect(returnedToDraftMeta.validate(undefined).error).toBeDefined()
    expect(answered(changeSchemas.removedFromDataAssetDocument, {})).toBe(false)
    expect(
      answered(changeSchemas.removedFromDataAssetDocument, {
        returnedToDraft: false
      })
    ).toBe(true)
    expect(
      responseSchemas.dataAssetChangedDocument.validate({
        data: {
          type: 'dataAssets',
          id: 'DA11111',
          attributes: { titleName: 'x' }
        }
      }).error
    ).toBeDefined()
  })
})
