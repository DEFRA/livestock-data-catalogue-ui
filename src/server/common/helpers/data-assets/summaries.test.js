import { exampleResponse } from '#/test-helpers/openapi.js'
import { dataAssetHref, readDataAssetSummaries } from './summaries.js'

const names = {
  dataAssetTypes: new Map([['TRANSACTIONAL_DATA', 'Transactional Data']]),
  domains: new Map([['ANIMAL', 'Animal']]),
  organisations: new Map([
    ['00000000-0000-4000-8000-000000000001', 'Example Agency']
  ])
}

function searchBody(change = () => {}) {
  const { body } = exampleResponse('/v1/data-assets', 'get', 200)
  change(body.data[0])
  return body
}

describe('#dataAssetHref', () => {
  test('Should give the data asset page for an identifier', () => {
    expect(dataAssetHref('DA11111')).toBe('/data-assets/DA11111')
  })

  test.each(['../admin', 'DA1111', 'da11111', 'DA11111/', 'DA1111I', ''])(
    'Should refuse %j, because it is not an identifier',
    (identifier) => {
      expect(() => dataAssetHref(identifier)).toThrow(
        'CATALOGUE_API_INVALID_PATH'
      )
    }
  )
})

describe('#readDataAssetSummaries', () => {
  test("Should read the contract's example as what a list of results needs, with names and no codes", () => {
    expect(readDataAssetSummaries(searchBody(), names)).toEqual([
      {
        identifier: 'DA11111',
        href: '/data-assets/DA11111',
        title: 'Example Animal Movements',
        description:
          'Example movements of cattle, sheep, goats and pigs between holdings',
        isDeprecated: false,
        typeName: 'Transactional Data',
        domainName: 'Animal',
        organisationName: 'Example Agency',
        lastUpdated: '1 October 2026'
      }
    ])
  })

  test('Should mark a deprecated data asset', () => {
    const body = searchBody((dataAsset) => {
      dataAsset.relationships.publicationState.data.id = 'DEPRECATED'
    })

    expect(readDataAssetSummaries(body, names)[0].isDeprecated).toBe(true)
  })

  test('Should cut a long description at a word, with an ellipsis', () => {
    const body = searchBody((dataAsset) => {
      dataAsset.attributes.description = `${'word '.repeat(60)}end`
    })

    const { description } = readDataAssetSummaries(body, names)[0]

    expect(description.endsWith('word…')).toBe(true)
    expect(description.length).toBeLessThanOrEqual(201)
  })

  test('Should leave out a name the lists cannot give, and never show the code instead', () => {
    const body = searchBody()

    const [summary] = readDataAssetSummaries(body, {
      dataAssetTypes: new Map(),
      domains: new Map(),
      organisations: new Map()
    })

    expect(summary.typeName).toBeUndefined()
    expect(summary.domainName).toBeUndefined()
    expect(summary.organisationName).toBeUndefined()
    expect(JSON.stringify(summary)).not.toContain('TRANSACTIONAL_DATA')
  })

  test('Should leave out a date that is not a real date, and a description it does not have', () => {
    const body = searchBody((dataAsset) => {
      dataAsset.attributes.modificationDate = 'last week'
      delete dataAsset.attributes.description
      delete dataAsset.relationships.domain
    })

    const [summary] = readDataAssetSummaries(body, names)

    expect(summary.lastUpdated).toBeUndefined()
    expect(summary.description).toBe('')
    expect(summary.domainName).toBeUndefined()
  })

  test('Should read data assets with no name maps, for a page that shows no names', () => {
    const [summary] = readDataAssetSummaries(searchBody())

    expect(summary.title).toBe('Example Animal Movements')
    expect(summary.typeName).toBeUndefined()
    expect(summary.domainName).toBeUndefined()
    expect(summary.organisationName).toBeUndefined()
  })

  test('Should read no data assets from an empty page', () => {
    expect(readDataAssetSummaries({ data: [] }, names)).toEqual([])
  })
})
