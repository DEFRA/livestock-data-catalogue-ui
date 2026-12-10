import {
  dataAssetDocument as fixtureDocument,
  ids,
  includedRecord
} from '#/test-helpers/data-asset-fixtures.js'
import { exampleResponse, openApi } from '#/test-helpers/openapi.js'
import {
  checkAgainst,
  dataAssetChangedDocument,
  dataAssetDocument,
  dataAssetListDocument,
  dataServiceDocument,
  deliveryGroupDocument,
  deliveryGroupListDocument,
  directoryUserListDocument,
  distributionChangedDocument,
  errorDocument,
  governanceChangedDocument,
  informationAssetDocument,
  keywordDocument,
  listDocument,
  organisationDocument,
  organisationListDocument,
  personDocument,
  personListDocument,
  publicationChecksDocument,
  referenceListDocument,
  referenceValueDocument,
  relationshipChangedDocument,
  removedFromDataAssetDocument,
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

describe('#dataAssetDocument bounds on what the data asset page writes into markup', () => {
  const overlong = (max) => 'a'.repeat(max + 1)

  // [what, where it is, the longest allowed length]
  const bounded = [
    ['a person’s name', ['people', ids.owner], 'name', 256],
    [
      'a person’s email address',
      ['people', ids.owner],
      'emailAddressReference',
      320
    ],
    ['an organisation’s name', ['organisations', ids.agency], 'name', 200],
    [
      'a delivery group’s name',
      ['deliveryGroups', ids.deliveryGroup],
      'name',
      200
    ],
    [
      'an information asset’s name',
      ['informationAssets', ids.informationAsset],
      'name',
      200
    ],
    [
      'a retention period',
      ['informationAssets', ids.informationAsset],
      'retentionPeriodDescription',
      2000
    ],
    ['a keyword', ['keywords', ids.keyword], 'name', 200],
    [
      'a distribution’s name',
      ['distributions', ids.apiDistribution],
      'name',
      200
    ],
    [
      'a distribution’s description',
      ['distributions', ids.apiDistribution],
      'description',
      2000
    ],
    [
      'an access address',
      ['distributions', ids.apiDistribution],
      'accessReference',
      2048
    ],
    [
      'a download address',
      ['distributions', ids.apiDistribution],
      'downloadReference',
      2048
    ],
    [
      'a broker reference',
      ['distributions', ids.streamDistribution],
      'brokerReference',
      2048
    ],
    [
      'a topic name',
      ['distributions', ids.streamDistribution],
      'topicName',
      200
    ],
    [
      'a distribution’s version',
      ['distributions', ids.apiDistribution],
      'versionNumber',
      200
    ],
    [
      'a data service’s title',
      ['dataServices', ids.dataService],
      'titleName',
      200
    ],
    [
      'a data service’s address',
      ['dataServices', ids.dataService],
      'endpointReference',
      2048
    ],
    [
      'a related data asset’s title',
      ['dataAssets', 'DA11112'],
      'titleName',
      200
    ],
    [
      'a relationship’s target',
      ['dataAssetRelationships', '00000000-0000-4000-8000-000000000902'],
      'targetResourceIdentifier',
      2048
    ],
    [
      'a relationship’s description',
      ['dataAssetRelationships', '00000000-0000-4000-8000-000000000902'],
      'description',
      2000
    ]
  ]

  test('Should accept the fixture’s full document, with every kind of included record', () => {
    expect(
      checkAgainst(dataAssetDocument, fixtureDocument({ canManage: true }))
        .isValid
    ).toBe(true)
  })

  test.each(bounded)(
    'Should accept %s at its longest and refuse it one character longer',
    (_what, [type, id], member, max) => {
      const atMax = fixtureDocument()
      includedRecord(atMax, type, id).attributes[member] = 'a'.repeat(max)
      const tooLong = fixtureDocument()
      includedRecord(tooLong, type, id).attributes[member] = overlong(max)

      expect(checkAgainst(dataAssetDocument, atMax).isValid).toBe(true)
      expect(checkAgainst(dataAssetDocument, tooLong).isValid).toBe(false)
    }
  )

  test.each([
    ['title', 'titleName', 200],
    ['description', 'description', 2000],
    ['access rights', 'accessRightsDescription', 2000],
    ['provenance', 'provenanceDescription', 2000],
    ['spatial coverage', 'spatialCoverageDescription', 2000],
    ['version', 'versionNumber', 200]
  ])(
    'Should refuse a data asset’s %s over %d characters',
    (_what, member, max) => {
      const document = fixtureDocument()
      document.data.attributes[member] = overlong(max)

      expect(checkAgainst(dataAssetDocument, document).isValid).toBe(false)
    }
  )

  test('Should accept a data service that has no address, in the data asset', () => {
    const document = fixtureDocument()
    delete includedRecord(document, 'dataServices', ids.dataService).attributes
      .endpointReference

    expect(checkAgainst(dataAssetDocument, document).isValid).toBe(true)
  })

  test("Should accept the contract's list of data services, which has one with no endpoint address", () => {
    const body = example('/v1/data-services')

    expect(
      body.data.map(({ attributes }) => attributes.endpointReference)
    ).toContain(undefined)
    expect(checkAgainst(listDocument, body).isValid).toBe(true)
  })

  test('Should accept a person the directory gave no name or email address for', () => {
    const document = fixtureDocument()
    const owner = includedRecord(document, 'people', ids.owner)
    owner.attributes = { name: null, emailAddressReference: null }
    owner.meta.directoryStatus = 'unavailable'

    expect(checkAgainst(dataAssetDocument, document).isValid).toBe(true)
  })

  test.each([
    [
      'a directory status it does not know',
      (document) => {
        includedRecord(document, 'people', ids.owner).meta.directoryStatus =
          'maybe'
      }
    ],
    [
      'a keyword language tag over 35 characters',
      (document) => {
        includedRecord(
          document,
          'keywords',
          ids.keyword
        ).attributes.languageCode = overlong(35)
      }
    ],
    [
      'a negative size',
      (document) => {
        includedRecord(
          document,
          'distributions',
          ids.apiDistribution
        ).attributes.byteSizeQuantity = -1
      }
    ],
    [
      'a withdrawn flag that is not true or false',
      (document) => {
        includedRecord(
          document,
          'dataAssetCustodians',
          '00000000-0000-4000-8000-000000000801'
        ).attributes.withdrawnFlag = 'no'
      }
    ],
    [
      'a person’s name that is not text',
      (document) => {
        includedRecord(document, 'people', ids.owner).attributes.name = { a: 1 }
      }
    ]
  ])('Should refuse %s', (_scenario, change) => {
    const document = fixtureDocument()
    change(document)

    expect(checkAgainst(dataAssetDocument, document).isValid).toBe(false)
  })

  test('Should check a record of a kind it does not know only in general, and let its other members through', () => {
    const document = fixtureDocument()
    document.included.push({
      type: 'somethingNew',
      id: 'X1',
      attributes: { anything: overlong(5000) }
    })

    expect(checkAgainst(dataAssetDocument, document).isValid).toBe(true)
  })
})

describe('#publicationChecksDocument', () => {
  const path = '/v1/data-assets/{dataAssetIdentifier}/publication-checks'

  test("Should accept the contract's example of the outstanding checks", () => {
    expect(checkAgainst(publicationChecksDocument, example(path)).isValid).toBe(
      true
    )
  })

  test('Should accept a data asset with nothing outstanding and no recommendation', () => {
    const body = example(path)
    body.data.attributes.outstandingChecks = []
    body.data.attributes.recommendations = []

    expect(checkAgainst(publicationChecksDocument, body).isValid).toBe(true)
  })

  test.each([
    [
      'no outstanding checks list',
      (body) => delete body.data.attributes.outstandingChecks
    ],
    [
      'no recommendations list',
      (body) => delete body.data.attributes.recommendations
    ],
    [
      'a check with no member',
      (body) => delete body.data.attributes.outstandingChecks[0].member
    ],
    [
      'a check with no code',
      (body) => delete body.data.attributes.outstandingChecks[0].code
    ],
    [
      'a code that is not made of capital letters',
      (body) => {
        body.data.attributes.outstandingChecks[0].code = 'attribute outstanding'
      }
    ],
    [
      'an identifier that is not a data asset identifier',
      (body) => {
        body.data.id = 'DA1'
      }
    ],
    [
      'another type',
      (body) => {
        body.data.type = 'dataAssets'
      }
    ],
    [
      'a detail of more than 500 characters',
      (body) => {
        body.data.attributes.outstandingChecks[0].detail = 'a'.repeat(501)
      }
    ]
  ])('Should refuse %s', (_name, change) => {
    const body = example(path)
    change(body)

    expect(checkAgainst(publicationChecksDocument, body).isValid).toBe(false)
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

describe('#organisationDocument and #organisationListDocument', () => {
  function organisation() {
    return structuredClone(example('/v1/organisations').data[0])
  }

  test("Should accept the contract's examples", () => {
    expect(
      checkAgainst(organisationListDocument, example('/v1/organisations'))
        .isValid
    ).toBe(true)
    expect(
      checkAgainst(organisationDocument, { data: organisation() }).isValid
    ).toBe(true)
  })

  test('Should accept an organisation with no parent, abbreviated name, description or website', () => {
    const resource = organisation()
    resource.relationships.parentOrganisation.data = null
    delete resource.relationships.parentOrganisation
    delete resource.attributes.abbreviatedName
    delete resource.attributes.description
    delete resource.attributes.websiteReference

    expect(checkAgainst(organisationDocument, { data: resource }).isValid).toBe(
      true
    )
  })

  test.each([
    ['another type', (resource) => (resource.type = 'people')],
    ['an ID that is not a GUID', (resource) => (resource.id = 'ea')],
    ['no name', (resource) => delete resource.attributes.name],
    [
      'a name of more than 200 characters',
      (resource) => (resource.attributes.name = 'n'.repeat(201))
    ],
    [
      'a description of more than 2,000 characters',
      (resource) => (resource.attributes.description = 'd'.repeat(2001))
    ],
    [
      'a website of more than 2,048 characters',
      (resource) => (resource.attributes.websiteReference = 'w'.repeat(2049))
    ],
    ['no type', (resource) => delete resource.relationships.organisationType],
    [
      'a type with no code',
      (resource) => (resource.relationships.organisationType.data.id = '')
    ],
    [
      'a parent that is not an organisation',
      (resource) =>
        (resource.relationships.parentOrganisation.data.type = 'people')
    ]
  ])('Should refuse an organisation with %s', (_name, change) => {
    const resource = organisation()
    change(resource)

    expect(checkAgainst(organisationDocument, { data: resource }).isValid).toBe(
      false
    )
  })

  test('Should refuse a list with no page counts', () => {
    const body = example('/v1/organisations')
    delete body.meta.page

    expect(checkAgainst(organisationListDocument, body).isValid).toBe(false)
  })
})

describe('#deliveryGroupDocument and #deliveryGroupListDocument', () => {
  function deliveryGroup() {
    return structuredClone(example('/v1/delivery-groups').data[0])
  }

  test("Should accept the contract's examples", () => {
    expect(
      checkAgainst(deliveryGroupListDocument, example('/v1/delivery-groups'))
        .isValid
    ).toBe(true)
    expect(
      checkAgainst(deliveryGroupDocument, { data: deliveryGroup() }).isValid
    ).toBe(true)
  })

  test('Should accept a delivery group with no description', () => {
    const resource = deliveryGroup()
    delete resource.attributes.description

    expect(
      checkAgainst(deliveryGroupDocument, { data: resource }).isValid
    ).toBe(true)
  })

  test.each([
    ['another type', (resource) => (resource.type = 'organisations')],
    ['an ID that is not a GUID', (resource) => (resource.id = 'dg')],
    ['no name', (resource) => delete resource.attributes.name],
    [
      'a name of more than 200 characters',
      (resource) => (resource.attributes.name = 'n'.repeat(201))
    ],
    [
      'a description of more than 2,000 characters',
      (resource) => (resource.attributes.description = 'd'.repeat(2001))
    ],
    [
      'no organisation',
      (resource) => delete resource.relationships.organisation
    ],
    [
      'an organisation that is not one',
      (resource) => (resource.relationships.organisation.data.type = 'people')
    ],
    [
      'no organisation to link to',
      (resource) => (resource.relationships.organisation.data = null)
    ]
  ])('Should refuse a delivery group with %s', (_name, change) => {
    const resource = deliveryGroup()
    change(resource)

    expect(
      checkAgainst(deliveryGroupDocument, { data: resource }).isValid
    ).toBe(false)
  })

  test('Should refuse a list with no page counts', () => {
    const body = example('/v1/delivery-groups')
    delete body.meta.page

    expect(checkAgainst(deliveryGroupListDocument, body).isValid).toBe(false)
  })
})

describe('#referenceValueDocument', () => {
  function added() {
    return structuredClone(
      exampleResponse('/v1/data-asset-types', 'post', 201).body
    )
  }

  test("Should accept the contract's example of a value that has been added", () => {
    expect(checkAgainst(referenceValueDocument, added()).isValid).toBe(true)
  })

  test.each([
    ['no code', (body) => delete body.data.id],
    ['a code that is not a code', (body) => (body.data.id = 'not a code!')],
    ['no name', (body) => delete body.data.attributes.name],
    [
      'a name of more than 200 characters',
      (body) => (body.data.attributes.name = 'n'.repeat(201))
    ],
    ['no data', (body) => delete body.data]
  ])('Should refuse a value with %s', (_name, change) => {
    const body = added()
    change(body)

    expect(checkAgainst(referenceValueDocument, body).isValid).toBe(false)
  })
})

describe('#personListDocument and #personDocument', () => {
  function list() {
    return example('/v1/people')
  }

  test("Should accept the contract's examples", () => {
    expect(checkAgainst(personListDocument, list()).isValid).toBe(true)
    expect(checkAgainst(personDocument, { data: list().data[0] }).isValid).toBe(
      true
    )
  })

  test.each(['found', 'notFound', 'unavailable'])(
    'Should accept a person whose directory status is %s, with no name or email address when the directory could not give them',
    (status) => {
      const body = list()
      body.data[0].meta.directoryStatus = status
      body.data[0].attributes.name = status === 'found' ? 'Example' : null
      body.data[0].attributes.emailAddressReference = null

      expect(checkAgainst(personListDocument, body).isValid).toBe(true)
    }
  )

  test.each([
    ['another type', (body) => (body.data[0].type = 'organisations')],
    ['an ID that is not a GUID', (body) => (body.data[0].id = 'p1')],
    ['no directory status', (body) => delete body.data[0].meta.directoryStatus],
    [
      'a directory status it does not know',
      (body) => (body.data[0].meta.directoryStatus = 'maybe')
    ],
    [
      'a name of more than 256 characters',
      (body) => (body.data[0].attributes.name = 'n'.repeat(257))
    ],
    [
      'an email address of more than 320 characters',
      (body) =>
        (body.data[0].attributes.emailAddressReference = 'e'.repeat(321))
    ],
    ['no page counts', (body) => delete body.meta.page]
  ])('Should refuse a list with %s', (_name, change) => {
    const body = list()
    change(body)

    expect(checkAgainst(personListDocument, body).isValid).toBe(false)
  })
})

describe('#directoryUserListDocument', () => {
  function search() {
    return exampleResponse('/v1/directory-users/searches', 'post', 200).body
  }

  test("Should accept the contract's example", () => {
    expect(checkAgainst(directoryUserListDocument, search()).isValid).toBe(true)
  })

  test('Should accept a user with no email address', () => {
    const body = search()
    delete body.data[0].attributes.emailAddressReference

    expect(checkAgainst(directoryUserListDocument, body).isValid).toBe(true)
  })

  test('Should accept nobody found', () => {
    expect(
      checkAgainst(directoryUserListDocument, { data: [], meta: { total: 0 } })
        .isValid
    ).toBe(true)
  })

  test.each([
    ['another type', (body) => (body.data[0].type = 'people')],
    ['an ID that is not a GUID', (body) => (body.data[0].id = 'u1')],
    ['no name', (body) => delete body.data[0].attributes.name],
    ['an empty name', (body) => (body.data[0].attributes.name = '')],
    [
      'more than 25 users, which the API never sends',
      (body) => (body.data = Array.from({ length: 26 }, () => body.data[0]))
    ]
  ])('Should refuse an answer with %s', (_name, change) => {
    const body = search()
    change(body)

    expect(checkAgainst(directoryUserListDocument, body).isValid).toBe(false)
  })
})

describe('#dataAssetChangedDocument', () => {
  function changed(returnedToDraft = false) {
    return {
      ...fixtureDocument({ canManage: true }),
      meta: { returnedToDraft }
    }
  }

  test.each([true, false])(
    'Should accept a changed data asset with returnedToDraft %s',
    (returnedToDraft) => {
      expect(
        checkAgainst(dataAssetChangedDocument, changed(returnedToDraft)).isValid
      ).toBe(true)
    }
  )

  test.each([
    ['no meta', (body) => delete body.meta],
    ['no returnedToDraft', (body) => (body.meta = {})],
    [
      'a returnedToDraft that is not true or false',
      (body) => (body.meta.returnedToDraft = 'yes')
    ]
  ])('Should refuse an answer with %s', (_name, change) => {
    const body = changed()
    change(body)

    expect(checkAgainst(dataAssetChangedDocument, body).isValid).toBe(false)
  })
})

describe('#governanceChangedDocument', () => {
  const assignmentsPath =
    '/v1/data-assets/{dataAssetIdentifier}/governance-assignments'
  const custodiansPath = '/v1/data-assets/{dataAssetIdentifier}/custodians'

  test.each([
    ['an added assignment', assignmentsPath, 'post', 201, 'added'],
    [
      'an ended assignment',
      `${assignmentsPath}/{assignmentId}`,
      'patch',
      200,
      'ended'
    ],
    [
      'a changed data owner',
      '/v1/data-assets/{dataAssetIdentifier}/data-owner-changes',
      'post',
      201,
      'changed'
    ],
    ['an added custodian', custodiansPath, 'post', 201, 'added'],
    [
      'an ended custodian',
      `${custodiansPath}/{custodianId}`,
      'patch',
      200,
      'ended'
    ]
  ])("Should accept the contract's example of %s", (_name, ...request) => {
    const [path, method, status, name] = request
    const { body } = exampleResponse(path, method, status, name)

    expect(checkAgainst(governanceChangedDocument, body).isValid).toBe(true)
  })

  test.each([
    ['no meta', (body) => delete body.meta],
    ['no returnedToDraft', (body) => (body.meta = {})],
    ['another type', (body) => (body.data.type = 'people')],
    ['an ID that is not a GUID', (body) => (body.data.id = 'a1')],
    ['no data', (body) => delete body.data]
  ])('Should refuse an answer with %s', (_name, change) => {
    const { body } = exampleResponse(assignmentsPath, 'post', 201, 'added')
    change(body)

    expect(checkAgainst(governanceChangedDocument, body).isValid).toBe(false)
  })
})

describe('#distributionChangedDocument and #removedFromDataAssetDocument', () => {
  const path = '/v1/data-assets/{dataAssetIdentifier}/distributions'
  const item = `${path}/{distributionId}`

  test.each([
    ['an added distribution', path, 'post', 201, 'added'],
    ['a changed distribution', item, 'patch', 200, 'changed']
  ])("Should accept the contract's example of %s", (_name, ...request) => {
    const [requestPath, method, status, name] = request
    const { body } = exampleResponse(requestPath, method, status, name)

    expect(checkAgainst(distributionChangedDocument, body).isValid).toBe(true)
  })

  test.each([
    ['no meta', (body) => delete body.meta],
    ['no returnedToDraft', (body) => (body.meta = {})],
    ['another type', (body) => (body.data.type = 'dataAssets')],
    ['an ID that is not a GUID', (body) => (body.data.id = 'd1')],
    ['no data', (body) => delete body.data]
  ])('Should refuse a distribution answer with %s', (_name, change) => {
    const { body } = exampleResponse(path, 'post', 201, 'added')
    change(body)

    expect(checkAgainst(distributionChangedDocument, body).isValid).toBe(false)
  })

  test("Should accept the contract's example of a removal, which has no data, and refuse one with no meta", () => {
    const { body } = exampleResponse(item, 'delete', 200)

    expect(checkAgainst(removedFromDataAssetDocument, body).isValid).toBe(true)
    expect(checkAgainst(removedFromDataAssetDocument, {}).isValid).toBe(false)
    expect(
      checkAgainst(removedFromDataAssetDocument, { meta: {} }).isValid
    ).toBe(false)
  })
})

describe('#dataServiceDocument', () => {
  test("Should accept the contract's example of an added data service", () => {
    const { body } = exampleResponse('/v1/data-services', 'post', 201)

    expect(checkAgainst(dataServiceDocument, body).isValid).toBe(true)
  })

  test("Should accept the contract's example of a data service added with no endpoint, which has no endpointReference (LDATSPR-68)", () => {
    const { body } = exampleResponse(
      '/v1/data-services',
      'post',
      201,
      'addedWithNoEndpoint'
    )

    expect(body.data.attributes).not.toHaveProperty('endpointReference')
    expect(checkAgainst(dataServiceDocument, body).isValid).toBe(true)
  })

  test('Should agree with the contract that only the title of a data service is needed', () => {
    const { attributes } = openApi.components.schemas.DataService.properties

    expect(attributes.required).toEqual(['titleName'])
    expect(attributes.properties).toHaveProperty('endpointReference')
  })

  test.each([
    ['another type', (body) => (body.data.type = 'people')],
    ['an ID that is not a GUID', (body) => (body.data.id = 's1')],
    ['no title', (body) => delete body.data.attributes.titleName],
    ['no attributes', (body) => delete body.data.attributes]
  ])('Should refuse a data service with %s', (_name, change) => {
    const { body } = exampleResponse('/v1/data-services', 'post', 201)
    change(body)

    expect(checkAgainst(dataServiceDocument, body).isValid).toBe(false)
  })
})

describe('#keywordDocument', () => {
  const keyword = () => ({
    data: {
      type: 'keywords',
      id: ids.keyword,
      attributes: { name: 'Cattle', languageCode: 'en' }
    }
  })

  test("Should accept the contract's example", () => {
    const body = exampleResponse('/v1/keywords', 'post', 200).body

    expect(checkAgainst(keywordDocument, body).isValid).toBe(true)
  })

  test.each([
    ['another type', (body) => (body.data.type = 'people')],
    ['an ID that is not a GUID', (body) => (body.data.id = 'k1')],
    ['no name', (body) => delete body.data.attributes.name],
    [
      'a name of more than 200 characters',
      (body) => (body.data.attributes.name = 'a'.repeat(201))
    ]
  ])('Should refuse a keyword with %s', (_name, change) => {
    const body = keyword()
    change(body)

    expect(checkAgainst(keywordDocument, body).isValid).toBe(false)
  })

  test('Should accept a keyword that is well formed', () => {
    expect(checkAgainst(keywordDocument, keyword()).isValid).toBe(true)
  })
})

describe('#informationAssetDocument', () => {
  test("Should accept the contract's example of an added information asset", () => {
    const { body } = exampleResponse('/v1/information-assets', 'post', 201)

    expect(checkAgainst(informationAssetDocument, body).isValid).toBe(true)
  })

  test.each([
    ['another type', (body) => (body.data.type = 'people')],
    ['an ID that is not a GUID', (body) => (body.data.id = 'i1')],
    ['no name', (body) => delete body.data.attributes.name],
    ['no attributes', (body) => delete body.data.attributes]
  ])('Should refuse an information asset with %s', (_name, change) => {
    const { body } = exampleResponse('/v1/information-assets', 'post', 201)
    change(body)

    expect(checkAgainst(informationAssetDocument, body).isValid).toBe(false)
  })
})

describe('#relationshipChangedDocument', () => {
  const path = '/v1/data-assets/{dataAssetIdentifier}/data-asset-relationships'

  test("Should accept the contract's example of an added relationship, which says whether the data asset went back to Draft", () => {
    const { body } = exampleResponse(path, 'post', 201)

    expect(checkAgainst(relationshipChangedDocument, body).isValid).toBe(true)
  })

  test.each([
    ['another type', (body) => (body.data.type = 'distributions')],
    ['an ID that is not a GUID', (body) => (body.data.id = 'r1')],
    ['no meta.returnedToDraft', (body) => delete body.meta.returnedToDraft],
    ['no relationship', (body) => delete body.data]
  ])('Should refuse a change with %s', (_name, change) => {
    const { body } = exampleResponse(path, 'post', 201)
    change(body)

    expect(checkAgainst(relationshipChangedDocument, body).isValid).toBe(false)
  })
})
