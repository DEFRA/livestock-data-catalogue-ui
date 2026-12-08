import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'

import { openApi } from '#/test-helpers/openapi.js'
import { createCatalogueApiClient } from './client.js'
import { errorKinds } from './errors.js'
import {
  dataAssetIdentifierPattern,
  dataAssetIdentifierSchema,
  dataAssetItemPath,
  dataAssetPath,
  recordPath,
  referenceCodePattern,
  referenceCodeSchema,
  uuidPattern,
  uuidSchema
} from './path-patterns.js'

const schemas = openApi.components.schemas
const fakeUuid = '00000000-0000-4000-8000-000000000001'

const attacks = [
  '',
  ' ',
  '../health',
  '..',
  '%2e%2e',
  'DA11111/../DA22222',
  'DA11111?x=1',
  'DA11111#x',
  'DA11111\n',
  'da11111',
  'DA11111 ',
  '/v1/me',
  '//evil.example',
  'https://evil.example',
  '<script>',
  '__proto__'
]

function failureOf(call) {
  try {
    call()
  } catch (error) {
    return error
  }
  throw new Error('The call did not fail')
}

describe('The patterns for IDs in an API path', () => {
  test.each([
    [
      'a data asset identifier',
      dataAssetIdentifierPattern,
      schemas.DataAssetIdentifier
    ],
    ['a UUID', uuidPattern, schemas.Uuid],
    ['a reference code', referenceCodePattern, schemas.Code]
  ])(
    "Should be the pinned contract's pattern for %s, so they cannot drift",
    (_name, pattern, contractSchema) => {
      expect(pattern.source).toBe(new RegExp(contractSchema.pattern).source)
    }
  )

  test('Should limit a reference code to the length the contract gives', () => {
    expect(referenceCodeSchema.validate('A'.repeat(50)).error).toBeUndefined()
    expect(referenceCodeSchema.validate('A'.repeat(51)).error).toBeDefined()
    expect(schemas.Code.maxLength).toBe(50)
  })

  test.each(['DA11111', 'DAZZZZZ', 'DA1A2B3', 'DA99999'])(
    'Should accept the data asset identifier %s',
    (identifier) => {
      expect(
        dataAssetIdentifierSchema.validate(identifier).error
      ).toBeUndefined()
    }
  )

  test.each([fakeUuid, 'abcdef01-2345-6789-abcd-ef0123456789'])(
    'Should accept the UUID %s',
    (id) => {
      expect(uuidSchema.validate(id).error).toBeUndefined()
    }
  )

  test.each(['ANIMAL', 'OFFICIAL_SENSITIVE', 'A-B', 'X1'])(
    'Should accept the reference code %s',
    (code) => {
      expect(referenceCodeSchema.validate(code).error).toBeUndefined()
    }
  )

  test.each([
    ['a data asset identifier', dataAssetIdentifierSchema],
    ['a UUID', uuidSchema],
    ['a reference code', referenceCodeSchema]
  ])(
    'Should refuse anything that is not %s, including attacks on the path',
    (_name, schema) => {
      for (const attack of [...attacks, undefined, null, 12, {}, []]) {
        expect(schema.validate(attack).error).toBeDefined()
      }
    }
  )

  test.each([
    ['a data asset identifier', dataAssetIdentifierSchema, fakeUuid],
    ['a UUID', uuidSchema, 'DA11111'],
    ['a reference code', referenceCodeSchema, 'a_lower_case_code']
  ])('Should refuse the wrong kind of ID for %s', (_name, schema, wrong) => {
    expect(schema.validate(wrong).error).toBeDefined()
  })

  test.each(['DA1111I', 'DA1111L', 'DA1111', 'DA111111', 'DAAAAAAA'])(
    'Should refuse the data asset identifier %s, which has the wrong length or a letter that is never used',
    (identifier) => {
      expect(dataAssetIdentifierSchema.validate(identifier).error).toBeDefined()
    }
  )

  test('Should refuse a very long value quickly, without backtracking', () => {
    const long = `${'A_'.repeat(50_000)}!`
    const started = performance.now()

    for (const schema of [
      dataAssetIdentifierSchema,
      uuidSchema,
      referenceCodeSchema
    ]) {
      expect(schema.validate(long).error).toBeDefined()
    }
    expect(referenceCodePattern.test(long)).toBe(false)

    expect(performance.now() - started).toBeLessThan(1000)
  })

  test('Should refuse an upper case UUID, because the API sends them in lower case', () => {
    expect(
      uuidSchema.validate(fakeUuid.toUpperCase().replace('4', 'A')).error
    ).toBeDefined()
  })

  test('Should refuse a reference code with a double or trailing separator', () => {
    for (const code of ['A__B', '_A', 'A_', 'A--B', '-']) {
      expect(referenceCodeSchema.validate(code).error).toBeDefined()
    }
  })
})

describe('#dataAssetPath', () => {
  test('Should build the path of a data asset and of its parts', () => {
    expect(dataAssetPath('DA11111')).toBe('/v1/data-assets/DA11111')
    expect(dataAssetPath('DA11111', 'distributions')).toBe(
      '/v1/data-assets/DA11111/distributions'
    )
    expect(dataAssetPath('DA11111', 'data-owner-changes')).toBe(
      '/v1/data-assets/DA11111/data-owner-changes'
    )
  })

  test.each(attacks)('Should refuse the identifier %j', (attack) => {
    const error = failureOf(() => dataAssetPath(attack))

    expect(error).toMatchObject({
      kind: errorKinds.problem,
      code: 'CATALOGUE_API_INVALID_PATH'
    })
  })

  test.each(attacks.filter((attack) => attack !== ''))(
    'Should refuse the part %j, which is not a fixed name',
    (attack) => {
      expect(failureOf(() => dataAssetPath('DA11111', attack)).code).toBe(
        'CATALOGUE_API_INVALID_PATH'
      )
    }
  )

  test.each([undefined, null, 12, {}, ['DA11111']])(
    'Should refuse %j, which is not text',
    (value) => {
      expect(failureOf(() => dataAssetPath(value)).code).toBe(
        'CATALOGUE_API_INVALID_PATH'
      )
    }
  )

  test('Should only give paths the client accepts', async () => {
    const client = createCatalogueApiClient({ auth: {} })

    // The client refuses a call with no token before anything else, so the
    // path is only checked by its own pattern: build it the same way
    expect(dataAssetPath('DA11111', 'publication-checks')).toMatch(
      /^\/v1(?:\/[A-Za-z0-9_-]+)+$/
    )
    await expect(client.get(dataAssetPath('DA11111'))).rejects.toMatchObject({
      kind: errorKinds.noAccessToken
    })
  })
})

describe('#dataAssetItemPath', () => {
  test('Should build the path of a record inside a data asset', () => {
    expect(dataAssetItemPath('DA11111', 'distributions', fakeUuid)).toBe(
      `/v1/data-assets/DA11111/distributions/${fakeUuid}`
    )
  })

  test.each(attacks)('Should refuse the ID %j', (attack) => {
    expect(
      failureOf(() => dataAssetItemPath('DA11111', 'distributions', attack))
        .code
    ).toBe('CATALOGUE_API_INVALID_PATH')
  })

  test('Should refuse an identifier or a collection that is not a fixed name or pattern', () => {
    expect(
      failureOf(() => dataAssetItemPath('../x', 'distributions', fakeUuid)).code
    ).toBe('CATALOGUE_API_INVALID_PATH')
    expect(
      failureOf(() => dataAssetItemPath('DA11111', '../x', fakeUuid)).code
    ).toBe('CATALOGUE_API_INVALID_PATH')
  })
})

describe('#recordPath', () => {
  test('Should build the path of a record and of its parts', () => {
    expect(recordPath('organisations', fakeUuid)).toBe(
      `/v1/organisations/${fakeUuid}`
    )
    expect(recordPath('people', fakeUuid, 'something')).toBe(
      `/v1/people/${fakeUuid}/something`
    )
  })

  test.each(attacks)('Should refuse the ID %j', (attack) => {
    expect(failureOf(() => recordPath('organisations', attack)).code).toBe(
      'CATALOGUE_API_INVALID_PATH'
    )
  })

  test.each([
    '',
    'Organisations',
    '../me',
    'a/b',
    'people?x',
    'a--b',
    12,
    undefined
  ])(
    'Should refuse the collection %j, which is not a fixed name',
    (collection) => {
      expect(failureOf(() => recordPath(collection, fakeUuid)).code).toBe(
        'CATALOGUE_API_INVALID_PATH'
      )
    }
  )

  test('Should refuse a part that is not a fixed name', () => {
    expect(failureOf(() => recordPath('people', fakeUuid, '../me')).code).toBe(
      'CATALOGUE_API_INVALID_PATH'
    )
  })
})

describe('Source files', () => {
  function sourceFiles(directory) {
    return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
      const fullPath = path.join(directory, entry.name)
      if (entry.isDirectory()) {
        return sourceFiles(fullPath)
      }
      return entry.name.endsWith('.js') && !entry.name.endsWith('.test.js')
        ? [fullPath]
        : []
    })
  }

  test('Should never build an API path from raw request.params or payload', () => {
    const rawInPath = /\/v1\/[^`'"\n]*\$\{[^}]*(?:params|payload|query)/
    const offenders = sourceFiles(
      path.resolve(import.meta.dirname, '../../../..')
    ).filter((file) => rawInPath.test(readFileSync(file, 'utf8')))

    expect(offenders).toEqual([])
  })
})
