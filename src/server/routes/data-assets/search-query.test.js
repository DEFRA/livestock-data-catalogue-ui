import { readSearchQuery, searchQuerySchema } from './search-query.js'

const agencyId = '00000000-0000-4000-8000-000000000001'

describe('#readSearchQuery', () => {
  test('Should read an address with no query as a search for everything, on page 1', () => {
    expect(readSearchQuery({})).toEqual({
      searchWords: '',
      searchWordsError: null,
      selected: {
        type: [],
        domain: [],
        category: [],
        organisation: [],
        'delivery-group': []
      },
      page: 1,
      hasValidPage: true
    })
  })

  describe('Search words', () => {
    test('Should trim them and make runs of spaces single', () => {
      expect(
        readSearchQuery({ q: '  animal \t  movement\n ' }).searchWords
      ).toBe('animal movement')
    })

    test('Should normalise them to Unicode NFC, so the same letters count the same', () => {
      const decomposed = 'cafe\u0301'

      expect(readSearchQuery({ q: decomposed }).searchWords).toBe('caf\u00e9')
    })

    test('Should keep HTML as text, unchanged', () => {
      expect(
        readSearchQuery({ q: '<script>alert(1)</script>' }).searchWords
      ).toBe('<script>alert(1)</script>')
    })

    test('Should accept 100 characters', () => {
      const result = readSearchQuery({ q: 'a'.repeat(100) })

      expect(result.searchWordsError).toBeNull()
      expect(result.searchWords).toHaveLength(100)
    })

    test('Should refuse 101 characters, with the GOV.UK message, and keep the words', () => {
      const words = 'a'.repeat(101)

      expect(readSearchQuery({ q: words })).toMatchObject({
        searchWords: words,
        searchWordsError: 'Search terms must be 100 characters or fewer'
      })
    })

    test('Should count characters after spaces are made single, not as sent', () => {
      const words = `${'a'.repeat(50)}${' '.repeat(80)}${'b'.repeat(40)}`

      expect(readSearchQuery({ q: words }).searchWordsError).toBeNull()
    })

    test('Should count a character outside the basic plane as one character', () => {
      expect(
        readSearchQuery({ q: '😀'.repeat(100) }).searchWordsError
      ).toBeNull()
      expect(
        readSearchQuery({ q: '😀'.repeat(101) }).searchWordsError
      ).not.toBeNull()
    })

    test('Should treat words given more than once as no search words', () => {
      expect(readSearchQuery({ q: ['animal', 'movement'] })).toMatchObject({
        searchWords: '',
        searchWordsError: null
      })
    })

    test.each([[''], ['   '], [undefined]])(
      'Should treat %j as no search words',
      (q) => {
        expect(readSearchQuery({ q })).toMatchObject({
          searchWords: '',
          searchWordsError: null
        })
      }
    )
  })

  describe('Filters', () => {
    test('Should keep values that look like a code or an ID, in order, once each', () => {
      const { selected } = readSearchQuery({
        type: ['MASTER_DATA', 'REFERENCE_DATA', 'MASTER_DATA'],
        domain: 'ANIMAL',
        organisation: [agencyId]
      })

      expect(selected.type).toEqual(['MASTER_DATA', 'REFERENCE_DATA'])
      expect(selected.domain).toEqual(['ANIMAL'])
      expect(selected.organisation).toEqual([agencyId])
    })

    test.each([
      ['a code in lower case', { type: 'master_data' }],
      ['a value with a space', { domain: 'ANIMAL HEALTH' }],
      ['a value with markup', { category: '<b>MOVEMENT</b>' }],
      [
        'an organisation that is not a UUID',
        { organisation: 'EXAMPLE_AGENCY' }
      ],
      [
        'a delivery group in upper case',
        { 'delivery-group': 'AAAAAAAA-0000-4000-8000-00000000000A' }
      ],
      ['a code of 51 characters', { type: 'A'.repeat(51) }],
      ['an empty value', { type: '' }]
    ])('Should drop %s', (_scenario, query) => {
      const { selected } = readSearchQuery(query)

      expect(Object.values(selected).flat()).toEqual([])
    })

    test('Should drop the values after the first 100 of a filter, which no list has, rather than refuse the request', () => {
      const codes = Array.from(
        { length: 150 },
        (_value, index) => `CODE_${index}`
      )

      const { selected } = readSearchQuery({ domain: codes })

      expect(selected.domain).toHaveLength(100)
      expect(selected.domain[0]).toBe('CODE_0')
      expect(selected.domain[99]).toBe('CODE_99')
    })

    test('Should count the 100 values before dropping repeats and values that are not allowed', () => {
      const values = [
        ...Array.from({ length: 100 }, () => 'bad value'),
        'ANIMAL'
      ]

      expect(readSearchQuery({ domain: values }).selected.domain).toEqual([])
    })

    test('Should read only the 5 filters, and never another parameter', () => {
      const { selected } = readSearchQuery({
        'filter[domain]': 'ANIMAL',
        managed: 'true',
        sort: 'titleName',
        domain: 'HOLDING'
      })

      expect(Object.keys(selected)).toEqual([
        'type',
        'domain',
        'category',
        'organisation',
        'delivery-group'
      ])
      expect(selected.domain).toEqual(['HOLDING'])
    })
  })

  describe('Page', () => {
    test.each([
      [undefined, 1],
      ['1', 1],
      ['2', 2],
      ['999999', 999999]
    ])('Should read page %j as page %d', (page, expected) => {
      expect(readSearchQuery({ page })).toMatchObject({
        page: expected,
        hasValidPage: true
      })
    })

    test.each([
      '0',
      '-1',
      '1.5',
      'abc',
      '',
      '1e3',
      '01',
      '1000000',
      '99999999999999999999',
      ['1', '2']
    ])(
      'Should read page %j as not valid, so the page goes back to page 1',
      (page) => {
        expect(readSearchQuery({ page })).toMatchObject({
          page: 1,
          hasValidPage: false
        })
      }
    )
  })
})

describe('#searchQuerySchema', () => {
  test('Should accept every parameter of the page as text or as repeated text', () => {
    const { error } = searchQuerySchema.validate({
      q: 'animal',
      type: ['MASTER_DATA', 'REFERENCE_DATA'],
      domain: 'ANIMAL',
      category: '',
      organisation: agencyId,
      'delivery-group': [],
      page: '2'
    })

    expect(error).toBeUndefined()
  })

  test('Should accept a parameter repeated more than 100 times, because the extra values are dropped by readSearchQuery, not refused', () => {
    expect(
      searchQuerySchema.validate({
        domain: Array.from({ length: 150 }, () => 'A')
      }).error
    ).toBeUndefined()
  })

  test('Should let other parameters through, because the page reads only its own', () => {
    expect(searchQuerySchema.validate({ utm: 'x' }).error).toBeUndefined()
  })

  test.each([
    ['an object', { q: { a: 'b' } }],
    ['a number', { page: 2 }],
    ['a list that holds a list', { type: [['A']] }]
  ])('Should refuse %s', (_scenario, query) => {
    expect(searchQuerySchema.validate(query).error).toBeDefined()
  })
})
