import { exampleResponse } from '#/test-helpers/openapi.js'
import {
  indexIncluded,
  readErrors,
  readResource,
  relatedId,
  relatedIds,
  relatedMany,
  relatedOne,
  relatedResource,
  relatedResources
} from './json-api.js'

const organisation = {
  type: 'organisations',
  id: '00000000-0000-4000-8000-000000000001',
  attributes: { name: 'Example Agency', id: 'not-this' }
}
const keywords = ['one', 'two', 'three'].map((name, index) => ({
  type: 'keywords',
  id: `00000000-0000-4000-8000-00000000010${index}`,
  attributes: { name }
}))
const document = {
  data: {
    type: 'dataAssets',
    id: 'DA11111',
    relationships: {
      organisation: { data: { type: 'organisations', id: organisation.id } },
      deliveryGroup: { data: null },
      informationAsset: {
        data: {
          type: 'informationAssets',
          id: '00000000-0000-4000-8000-000000000999'
        }
      },
      keywords: {
        data: [
          ...keywords.map(({ type, id }) => ({ type, id })),
          { type: 'keywords', id: '00000000-0000-4000-8000-000000000998' }
        ]
      }
    }
  },
  included: [organisation, ...keywords]
}

describe('#readResource', () => {
  test('Should read attributes, meta and links as one record, with the ID and type that the resource gives', () => {
    expect(
      readResource({
        ...organisation,
        meta: { systemRevisionNumber: 2 },
        links: { self: '/v1/organisations/1' }
      })
    ).toEqual({
      id: organisation.id,
      type: 'organisations',
      name: 'Example Agency',
      meta: { systemRevisionNumber: 2 },
      links: { self: '/v1/organisations/1' }
    })
  })

  test('Should give empty meta and links when the resource has none', () => {
    expect(readResource({ type: 'domains', id: 'ANIMAL' })).toEqual({
      id: 'ANIMAL',
      type: 'domains',
      meta: {},
      links: {}
    })
  })
})

describe('#relatedOne', () => {
  const included = indexIncluded(document)

  test('Should find the included record a to-one relationship points to', () => {
    expect(relatedOne(document.data, 'organisation', included)).toMatchObject({
      id: organisation.id,
      name: 'Example Agency'
    })
  })

  test.each([
    ['an empty relationship', 'deliveryGroup'],
    ['a record that is not included', 'informationAsset'],
    ['a relationship the resource does not have', 'creator'],
    ['a to-many relationship', 'keywords']
  ])('Should give null for %s', (_scenario, name) => {
    expect(relatedOne(document.data, name, included)).toBeNull()
  })
})

describe('#relatedId', () => {
  test('Should give the ID a to-one relationship points to, even when the record is not included', () => {
    expect(relatedId(document.data, 'organisation')).toBe(organisation.id)
    expect(relatedId(document.data, 'informationAsset')).toBe(
      '00000000-0000-4000-8000-000000000999'
    )
  })

  test.each([
    ['an empty relationship', 'deliveryGroup'],
    ['a relationship the resource does not have', 'creator'],
    ['a to-many relationship', 'keywords']
  ])('Should give null for %s', (_scenario, name) => {
    expect(relatedId(document.data, name)).toBeNull()
  })
})

describe('#relatedIds', () => {
  test('Should give the IDs of a to-many relationship in order, whether or not their records are included', () => {
    expect(relatedIds(document.data, 'keywords')).toEqual([
      ...keywords.map(({ id }) => id),
      '00000000-0000-4000-8000-000000000998'
    ])
  })

  test.each(['organisation', 'deliveryGroup', 'creator'])(
    'Should give no IDs for the to-one or missing relationship %s',
    (name) => {
      expect(relatedIds(document.data, name)).toEqual([])
    }
  )
})

describe('#relatedResource', () => {
  const included = indexIncluded(document)

  test('Should give the included resource as sent, with its attributes and relationships', () => {
    expect(relatedResource(document.data, 'organisation', included)).toBe(
      organisation
    )
  })

  test.each([
    ['an empty relationship', 'deliveryGroup'],
    ['a record that is not included', 'informationAsset'],
    ['a relationship the resource does not have', 'creator'],
    ['a to-many relationship', 'keywords']
  ])('Should give null for %s', (_scenario, name) => {
    expect(relatedResource(document.data, name, included)).toBeNull()
  })
})

describe('#relatedResources', () => {
  const included = indexIncluded(document)

  test('Should give the included resources as sent, in order, leaving out any not included', () => {
    expect(relatedResources(document.data, 'keywords', included)).toEqual(
      keywords
    )
  })

  test.each(['organisation', 'nothing'])(
    'Should give an empty list for %s, which is not a to-many relationship',
    (name) => {
      expect(relatedResources(document.data, name, included)).toEqual([])
    }
  )
})

describe('#relatedMany', () => {
  const included = indexIncluded(document)

  test('Should find the included records of a to-many relationship, in order, leaving out any not included', () => {
    expect(
      relatedMany(document.data, 'keywords', included).map(({ name }) => name)
    ).toEqual(['one', 'two', 'three'])
  })

  test('Should give an empty list for anything that is not a to-many relationship', () => {
    expect(relatedMany(document.data, 'organisation', included)).toEqual([])
    expect(relatedMany(document.data, 'nothing', included)).toEqual([])
  })

  test('Should read a document that includes nothing', () => {
    expect(indexIncluded({ data: [] }).size).toBe(0)
  })
})

describe('#readErrors', () => {
  test("Should keep the code, status, member and meta of the contract's errors, and not the title or detail", () => {
    const errors = readErrors({
      errors: [
        {
          status: '400',
          code: 'REQUIRED',
          title: 'Required',
          detail: 'fake-detail with what the user typed',
          source: { pointer: '/data/attributes/titleName' }
        },
        {
          status: '400',
          code: 'INVALID_QUERY_PARAMETER',
          source: { parameter: 'page[size]' }
        },
        {
          status: '409',
          code: 'ATTRIBUTE_OUTSTANDING',
          meta: { member: 'accessRightsDescription' }
        },
        {
          status: '409',
          code: 'DRAFT_IS_LINKED',
          meta: { dataAssetIdentifiers: ['DA11111'], otherDataAssetCount: 0 }
        }
      ]
    })

    expect(errors).toEqual([
      {
        code: 'REQUIRED',
        status: '400',
        pointer: '/data/attributes/titleName'
      },
      {
        code: 'INVALID_QUERY_PARAMETER',
        status: '400',
        parameter: 'page[size]'
      },
      {
        code: 'ATTRIBUTE_OUTSTANDING',
        status: '409',
        member: 'accessRightsDescription'
      },
      {
        code: 'DRAFT_IS_LINKED',
        status: '409',
        dataAssetIdentifiers: ['DA11111'],
        otherDataAssetCount: 0
      }
    ])
    expect(JSON.stringify(errors)).not.toContain('fake-detail')
  })

  test('Should leave out an error with no code, such as the 401 the contract gives', () => {
    expect(readErrors(exampleResponse('/v1/me', 'get', 401).body)).toEqual([])
  })
})
