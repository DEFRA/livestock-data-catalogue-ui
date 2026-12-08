import { searchAddress } from './search-address.js'
import { searchFilters } from './search-filters.js'

describe('#searchFilters', () => {
  test('Should have the 5 filters of the search page, with the address parameters UI-PAGES.md gives', () => {
    expect(searchFilters.map(({ parameter }) => parameter)).toEqual([
      'type',
      'domain',
      'category',
      'organisation',
      'delivery-group'
    ])
  })

  test('Should give the API filter and facet each parameter stands for', () => {
    expect(
      searchFilters.map(({ apiFilter, facet }) => [apiFilter, facet])
    ).toEqual([
      ['dataAssetType', 'dataAssetType'],
      ['domain', 'domain'],
      ['category', 'category'],
      ['organisation', 'organisation'],
      ['deliveryGroup', 'deliveryGroup']
    ])
  })

  test('Should accept codes for the 3 reference filters, and UUIDs for organisations and delivery groups', () => {
    const [type, , , organisation, deliveryGroup] = searchFilters

    expect(type.pattern.test('MASTER_DATA')).toBe(true)
    expect(type.pattern.test('master data')).toBe(false)
    expect(
      organisation.pattern.test('00000000-0000-4000-8000-000000000001')
    ).toBe(true)
    expect(organisation.pattern.test('MASTER_DATA')).toBe(false)
    expect(
      deliveryGroup.pattern.test('00000000-0000-4000-8000-000000000101')
    ).toBe(true)
  })
})

describe('#searchAddress', () => {
  test('Should be the search page with nothing asked', () => {
    expect(searchAddress({})).toBe('/data-assets')
  })

  test('Should keep the search words, encoded', () => {
    expect(searchAddress({ searchWords: 'animal movement & <b>' })).toBe(
      '/data-assets?q=animal+movement+%26+%3Cb%3E'
    )
  })

  test('Should repeat a parameter for each selected value, in the order of the filters', () => {
    expect(
      searchAddress({
        selected: {
          domain: ['ANIMAL', 'HOLDING'],
          type: ['MASTER_DATA'],
          'delivery-group': ['00000000-0000-4000-8000-000000000101']
        }
      })
    ).toBe(
      '/data-assets?type=MASTER_DATA&domain=ANIMAL&domain=HOLDING&delivery-group=00000000-0000-4000-8000-000000000101'
    )
  })

  test('Should leave page 1 out and add any later page last', () => {
    expect(searchAddress({ searchWords: 'cattle', page: 1 })).toBe(
      '/data-assets?q=cattle'
    )
    expect(
      searchAddress({
        searchWords: 'cattle',
        selected: { domain: ['ANIMAL'] },
        page: 3
      })
    ).toBe('/data-assets?q=cattle&domain=ANIMAL&page=3')
  })

  test('Should ignore a parameter that is not a filter, so it never reaches an address', () => {
    expect(
      searchAddress({ selected: { unknown: ['x'], domain: ['ANIMAL'] } })
    ).toBe('/data-assets?domain=ANIMAL')
  })
})
