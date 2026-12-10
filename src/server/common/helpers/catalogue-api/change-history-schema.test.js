import { exampleResponse, openApi } from '#/test-helpers/openapi.js'
import { dataAssetChangeListDocument } from './change-history-schema.js'
import { checkAgainst } from './response-schemas.js'

const path = '/v1/data-assets/{dataAssetIdentifier}/changes'

describe('The change history, as the pinned contract has it (LDATSPR-68)', () => {
  const changeSchema = openApi.components.schemas.DataAssetChange
  const example = () => exampleResponse(path, 'get', 200).body

  test('Should accept every directory status the contract gives for who made a change, each with the role the contract says it goes with', () => {
    const statuses = openApi.components.schemas.MadeByDirectoryStatus.enum

    expect(statuses).toEqual([
      'found',
      'notFound',
      'unavailable',
      'notApplicable'
    ])
    for (const status of statuses) {
      const body = example()
      const isService = status === 'notApplicable'
      body.data[0].attributes.madeByRoleCode = isService
        ? 'SYSTEM'
        : 'DATA_STEWARD'
      body.data[0].attributes.madeByName = isService ? null : 'Example Steward'
      body.data[0].meta.madeByDirectoryStatus = status

      expect(
        checkAgainst(dataAssetChangeListDocument, body).isValid,
        status
      ).toBe(true)
    }
  })

  test('Should accept every role the contract gives, with the status that goes with it', () => {
    const roles =
      changeSchema.properties.attributes.properties.madeByRoleCode.enum

    expect(roles).toContain('SYSTEM')
    for (const role of roles) {
      const body = example()
      body.data[0].attributes.madeByRoleCode = role
      body.data[0].meta.madeByDirectoryStatus =
        role === 'SYSTEM' ? 'notApplicable' : 'found'

      expect(
        checkAgainst(dataAssetChangeListDocument, body).isValid,
        role
      ).toBe(true)
    }
  })

  test('Should keep notApplicable in the entry’s meta, where the contract puts it', () => {
    expect(
      changeSchema.properties.meta.properties.madeByDirectoryStatus.$ref
    ).toBe('#/components/schemas/MadeByDirectoryStatus')
    expect(openApi.components.schemas.DirectoryStatus.enum).not.toContain(
      'notApplicable'
    )
  })
})

describe('#dataAssetChangeListDocument', () => {
  const example = () => exampleResponse(path, 'get', 200).body

  test("Should accept the contract's example of a change history", () => {
    expect(checkAgainst(dataAssetChangeListDocument, example()).isValid).toBe(
      true
    )
  })

  test('Should accept every kind of value the contract gives: text, a number, yes or no, a list and nothing', () => {
    const body = example()
    body.data[0].attributes.attributeChanges = [
      { attributeName: 'a', previousValue: 'text', newValue: 7 },
      { attributeName: 'b', previousValue: true, newValue: ['one', 'two'] },
      { attributeName: 'c', previousValue: null, newValue: '' }
    ]

    expect(checkAgainst(dataAssetChangeListDocument, body).isValid).toBe(true)
  })

  test('Should accept a name that cannot be read, which is null, and a code that is new', () => {
    const body = example()
    body.data[0].attributes.madeByName = null
    body.data[0].attributes.changeTypeCode = 'SOMETHING_NEW'
    body.data[0].attributes.itemChanges[0].changeKindCode = 'MOVED'

    expect(checkAgainst(dataAssetChangeListDocument, body).isValid).toBe(true)
  })

  test("Should accept the contract's example of an entry the service made itself: the role SYSTEM, no name and a directory status of notApplicable", () => {
    const { body } = exampleResponse(path, 'get', 200, 'madeByTheService')
    const [entry] = body.data

    expect(entry.attributes.madeByRoleCode).toBe('SYSTEM')
    expect(entry.attributes.madeByName).toBeNull()
    expect(entry.meta.madeByDirectoryStatus).toBe('notApplicable')
    expect(checkAgainst(dataAssetChangeListDocument, body).isValid).toBe(true)
  })

  test("Should refuse the contract's example of an entry the service made itself when it says a directory found a person", () => {
    const { body } = exampleResponse(path, 'get', 200, 'madeByTheService')
    body.data[0].meta.madeByDirectoryStatus = 'found'

    expect(checkAgainst(dataAssetChangeListDocument, body).isValid).toBe(false)
  })

  test('Should accept an entry with the role SYSTEM that comes with a name, so the page can say who it was', () => {
    const body = example()
    body.data[0].attributes.madeByRoleCode = 'SYSTEM'
    body.data[0].attributes.madeByName = 'Example Steward'
    body.data[0].meta.madeByDirectoryStatus = 'notApplicable'

    expect(checkAgainst(dataAssetChangeListDocument, body).isValid).toBe(true)
  })

  test.each([
    ['DATA_STEWARD', 'notApplicable'],
    ['CATALOGUE_ADMINISTRATOR', 'notApplicable'],
    ['SYSTEM', 'found'],
    ['SYSTEM', 'unavailable'],
    ['SYSTEM', 'notFound']
  ])(
    'Should refuse an entry with the role %s and the directory status %s, because notApplicable goes with SYSTEM and only SYSTEM',
    (role, status) => {
      const body = example()
      body.data[0].attributes.madeByRoleCode = role
      body.data[0].meta.madeByDirectoryStatus = status

      expect(checkAgainst(dataAssetChangeListDocument, body).isValid).toBe(
        false
      )
    }
  )

  test('Should accept a name of 256 characters, the longest Microsoft Entra ID gives, and refuse one of 257', () => {
    const body = example()
    body.data[0].attributes.madeByName = 'x'.repeat(256)

    expect(checkAgainst(dataAssetChangeListDocument, body).isValid).toBe(true)

    body.data[0].attributes.madeByName = 'x'.repeat(257)

    expect(checkAgainst(dataAssetChangeListDocument, body).isValid).toBe(false)
  })

  test('Should accept members it does not read', () => {
    const body = example()
    body.data[0].attributes.somethingNew = true
    body.meta.somethingNew = true

    expect(checkAgainst(dataAssetChangeListDocument, body).isValid).toBe(true)
  })

  test.each([
    ['no data', (body) => delete body.data],
    ['no total', (body) => delete body.meta.total],
    ['no pages', (body) => delete body.meta.page],
    ['another type', (body) => (body.data[0].type = 'dataAssets')],
    ['an ID that is not a GUID', (body) => (body.data[0].id = 'c1')],
    [
      'no directory status',
      (body) => delete body.data[0].meta.madeByDirectoryStatus
    ],
    [
      'a directory status it does not know',
      (body) => (body.data[0].meta.madeByDirectoryStatus = 'maybe')
    ],
    ['no time', (body) => delete body.data[0].meta.systemCreatedDateTime],
    [
      'a name that is too long',
      (body) => (body.data[0].attributes.madeByName = 'x'.repeat(257))
    ],
    [
      'a code that is not a code',
      (body) => (body.data[0].attributes.madeByRoleCode = '<b>admin</b>')
    ],
    [
      'a value that is an object',
      (body) =>
        (body.data[0].attributes.attributeChanges = [
          { attributeName: 'a', previousValue: {}, newValue: null }
        ])
    ],
    [
      'a member name that is not a member name',
      (body) =>
        (body.data[0].attributes.itemChanges[0].memberName = 'a b<script>')
    ],
    [
      'a value that is too long',
      (body) =>
        (body.data[0].attributes.attributeChanges = [
          {
            attributeName: 'a',
            previousValue: 'x'.repeat(2049),
            newValue: null
          }
        ])
    ]
  ])('Should refuse an answer with %s', (_name, change) => {
    const body = example()
    change(body)

    expect(checkAgainst(dataAssetChangeListDocument, body).isValid).toBe(false)
  })
})
