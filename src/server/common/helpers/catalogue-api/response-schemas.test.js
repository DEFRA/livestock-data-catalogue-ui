import { exampleResponse } from '#/test-helpers/openapi.js'
import {
  checkAgainst,
  dataAssetDocument,
  dataAssetListDocument,
  errorDocument,
  listDocument,
  referenceListDocument,
  signedInUserDocument
} from './response-schemas.js'

function example(path, status = 200, name) {
  return exampleResponse(path, 'get', status, name).body
}

describe('#signedInUserDocument', () => {
  test("Should accept the contract's example of GET /v1/me", () => {
    expect(checkAgainst(signedInUserDocument, example('/v1/me')).isValid).toBe(
      true
    )
  })

  test('Should accept a user who is not a registered person yet', () => {
    const body = example('/v1/me')
    body.data.relationships.person.data = null

    expect(checkAgainst(signedInUserDocument, body).isValid).toBe(true)
  })

  test('Should accept a role it does not know, which is ignored where roles are used', () => {
    const body = example('/v1/me')
    body.data.attributes.roles = ['DataSteward', 'ANewRole']

    expect(checkAgainst(signedInUserDocument, body).isValid).toBe(true)
  })

  test.each([
    ['no data', (body) => delete body.data],
    ['another type', (body) => (body.data.type = 'people')],
    ['an ID that is not a GUID', (body) => (body.data.id = 'not-a-guid')],
    ['no roles', (body) => delete body.data.attributes.roles],
    ['an empty list of roles', (body) => (body.data.attributes.roles = [])],
    ['a role that is not text', (body) => (body.data.attributes.roles = [1])],
    [
      'a role with characters it should not have',
      (body) => (body.data.attributes.roles = ['Data Steward<script>'])
    ],
    ['no person relationship', (body) => delete body.data.relationships.person],
    [
      'a person of another type',
      (body) => (body.data.relationships.person.data.type = 'organisations')
    ]
  ])('Should refuse a response with %s', (_scenario, change) => {
    const body = example('/v1/me')
    change(body)

    const { isValid, problems } = checkAgainst(signedInUserDocument, body)

    expect(isValid).toBe(false)
    expect(problems.length).toBeGreaterThan(0)
  })
})

describe('#listDocument', () => {
  test("Should accept the contract's list of organisations, with its links", () => {
    const body = example('/v1/organisations')

    expect(checkAgainst(listDocument, body).isValid).toBe(true)
  })

  test.each([
    ['no data', (body) => delete body.data],
    ['data that is not a list', (body) => (body.data = {})],
    ['a resource with no ID', (body) => delete body.data[0].id],
    ['a resource with no type', (body) => delete body.data[0].type],
    ['a next link that is not text', (body) => (body.links.next = 2)]
  ])('Should refuse a response with %s', (_scenario, change) => {
    const body = example('/v1/organisations')
    change(body)

    expect(checkAgainst(listDocument, body).isValid).toBe(false)
  })
})

describe('#referenceListDocument', () => {
  test.each(['/v1/domains', '/v1/licences', '/v1/security-classifications'])(
    "Should accept the contract's example of %s",
    (path) => {
      expect(checkAgainst(referenceListDocument, example(path)).isValid).toBe(
        true
      )
    }
  )

  test('Should refuse a value with no name', () => {
    const body = example('/v1/domains')
    delete body.data[0].attributes.name

    expect(checkAgainst(referenceListDocument, body).isValid).toBe(false)
  })

  test('Should accept a name of 200 characters and refuse one of 201', () => {
    const body = example('/v1/domains')

    body.data[0].attributes.name = 'a'.repeat(200)
    expect(checkAgainst(referenceListDocument, body).isValid).toBe(true)

    body.data[0].attributes.name = 'a'.repeat(201)
    expect(checkAgainst(referenceListDocument, body).isValid).toBe(false)
  })

  test('Should refuse a code with characters a code never has', () => {
    const body = example('/v1/domains')
    body.data[0].id = '../etc'

    expect(checkAgainst(referenceListDocument, body).isValid).toBe(false)
  })
})

describe('#dataAssetListDocument', () => {
  test("Should accept the contract's example of a search, with its facets", () => {
    expect(
      checkAgainst(dataAssetListDocument, example('/v1/data-assets')).isValid
    ).toBe(true)
  })

  test('Should accept a list with no facets, as a list of the data assets a user manages has none', () => {
    const body = example('/v1/data-assets')
    delete body.meta.facets

    expect(checkAgainst(dataAssetListDocument, body).isValid).toBe(true)
  })

  test.each([
    ['no data', (body) => delete body.data],
    ['no total', (body) => delete body.meta.total],
    ['a negative total', (body) => (body.meta.total = -1)],
    ['a total that is not a number', (body) => (body.meta.total = '1')],
    ['no page', (body) => delete body.meta.page],
    ['no total pages', (body) => delete body.meta.page.totalPages],
    ['a page number of 0', (body) => (body.meta.page.number = 0)],
    [
      'a data asset with an identifier that is not one',
      (body) => (body.data[0].id = '../DA11111')
    ],
    [
      'a data asset with no title',
      (body) => delete body.data[0].attributes.titleName
    ],
    [
      'a title of 201 characters',
      (body) => (body.data[0].attributes.titleName = 'a'.repeat(201))
    ],
    [
      'a description of 2,001 characters',
      (body) => (body.data[0].attributes.description = 'a'.repeat(2001))
    ],
    ['another type of resource', (body) => (body.data[0].type = 'people')],
    [
      'a facet with no count',
      (body) => delete body.meta.facets.domain[0].count
    ],
    ['a facet with no name', (body) => delete body.meta.facets.domain[0].name],
    [
      'a facet with a count that is not a whole number',
      (body) => (body.meta.facets.domain[0].count = 1.5)
    ]
  ])('Should refuse a list with %s', (_scenario, change) => {
    const body = example('/v1/data-assets')
    change(body)

    expect(checkAgainst(dataAssetListDocument, body).isValid).toBe(false)
  })
})

describe('#dataAssetDocument', () => {
  const body = () =>
    example(
      '/v1/data-assets/{dataAssetIdentifier}',
      200,
      'publishedForCatalogueUser'
    )

  test("Should accept the contract's examples of a data asset, for a manager and for someone who is not", () => {
    expect(checkAgainst(dataAssetDocument, body()).isValid).toBe(true)
    expect(
      checkAgainst(
        dataAssetDocument,
        example(
          '/v1/data-assets/{dataAssetIdentifier}',
          200,
          'publishedForManager'
        )
      ).isValid
    ).toBe(true)
  })

  test.each([
    ['no data', (asset) => delete asset.data],
    ['an identifier that is not one', (asset) => (asset.data.id = 'x')],
    ['no title', (asset) => delete asset.data.attributes.titleName],
    [
      'a permission that is not true or false',
      (asset) => (asset.data.meta.permissions.canManage = 'yes')
    ],
    [
      'an included record with no type',
      (asset) => delete asset.included[0].type
    ]
  ])('Should refuse a data asset with %s', (_scenario, change) => {
    const asset = body()
    change(asset)

    expect(checkAgainst(dataAssetDocument, asset).isValid).toBe(false)
  })
})

describe('#errorDocument', () => {
  test("Should accept the contract's errors, with and without a code", () => {
    expect(checkAgainst(errorDocument, example('/v1/me', 403)).isValid).toBe(
      true
    )
    expect(checkAgainst(errorDocument, example('/v1/me', 401)).isValid).toBe(
      true
    )
  })

  test.each([
    ['no errors', { errors: [] }],
    ['no errors member', {}],
    ['a code in lower case', { errors: [{ status: '400', code: 'required' }] }],
    ['a code with a space', { errors: [{ status: '400', code: 'NOT FOUND' }] }],
    [
      'an identifier that is not a data asset identifier',
      {
        errors: [
          {
            status: '409',
            code: 'DRAFT_IS_LINKED',
            meta: { dataAssetIdentifiers: ['<script>'] }
          }
        ]
      }
    ]
  ])('Should refuse %s', (_scenario, body) => {
    expect(checkAgainst(errorDocument, body).isValid).toBe(false)
  })
})

describe('#checkAgainst', () => {
  test('Should say which members failed, and never their values', () => {
    const body = example('/v1/me')
    body.data.id = 'fake-secret-value'

    const { problems } = checkAgainst(signedInUserDocument, body)

    expect(problems).toEqual(['data.id: string.guid'])
    expect(JSON.stringify(problems)).not.toContain('fake-secret-value')
  })

  test('Should name at most 10 members, so a large bad answer cannot fill the log', () => {
    const body = example('/v1/organisations')
    body.data = Array.from({ length: 30 }, () => ({}))

    const { isValid, problems } = checkAgainst(listDocument, body)

    expect(isValid).toBe(false)
    expect(problems).toHaveLength(10)
  })

  test('Should name the whole body when it is not an object', () => {
    expect(checkAgainst(signedInUserDocument, 'text').problems).toEqual([
      'body: object.base'
    ])
  })
})
