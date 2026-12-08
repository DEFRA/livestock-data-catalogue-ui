import {
  capitalised,
  formatByteSize,
  formatCalendarDate,
  isHttpsAddress,
  truncateText
} from './format-values.js'

describe('#capitalised', () => {
  test('Should put the first letter in capitals and leave the rest as it is', () => {
    expect(capitalised('the date it was created')).toBe(
      'The date it was created'
    )
    expect(capitalised('API')).toBe('API')
    expect(capitalised('')).toBe('')
  })
})

describe('#formatCalendarDate', () => {
  test.each([
    ['2026-10-01', '1 October 2026'],
    ['2026-11-25', '25 November 2026'],
    ['2026-02-28', '28 February 2026']
  ])('Should write %s as %s', (date, expected) => {
    expect(formatCalendarDate(date)).toBe(expected)
  })

  test.each([
    undefined,
    null,
    '',
    '2026-13-01',
    '2026-02-30',
    '25 November 2026',
    '2026-10-01T10:00:00Z',
    20261001
  ])('Should give nothing for %s, so a page leaves the row out', (value) => {
    expect(formatCalendarDate(value)).toBeUndefined()
  })
})

describe('#formatByteSize', () => {
  test.each([
    [0, '0 bytes'],
    [999, '999 bytes'],
    [1000, '1 KB'],
    [1500, '1.5 KB'],
    [2500000, '2.5 MB'],
    [1000000000, '1 GB'],
    [12345678901, '12.3 GB']
  ])('Should write %d bytes as %s', (bytes, expected) => {
    expect(formatByteSize(bytes)).toBe(expected)
  })

  test.each([undefined, null, -1, 1.5, '2000', Number.NaN])(
    'Should give nothing for %s',
    (value) => {
      expect(formatByteSize(value)).toBeUndefined()
    }
  )
})

describe('#isHttpsAddress', () => {
  test.each([
    'https://www.example.gov.uk',
    'https://api.example.gov.uk/movements?page=1#top',
    'https://www.example.gov.uk/contact?email=someone@example.gov.uk',
    'https://www.example.gov.uk/path/@name#a@b'
  ])('Should accept %s, which becomes a link', (address) => {
    expect(isHttpsAddress(address)).toBe(true)
  })

  test.each([
    'http://www.example.gov.uk',
    'amqps://broker.example.gov.uk',
    'kafka://broker.example.gov.uk:9092',
    'javascript:alert(1)',
    'https://user:secret@www.example.gov.uk/',
    'https://user@www.example.gov.uk/',
    'https://www.example.gov.uk@other.example/',
    'https://:@www.example.gov.uk/',
    'https://@www.example.gov.uk',
    'HTTP://example.gov.uk',
    'https//example.gov.uk',
    'not an address',
    '',
    undefined,
    null,
    42
  ])('Should refuse %s, which shows as text', (address) => {
    expect(isHttpsAddress(address)).toBe(false)
  })
})

describe('#truncateText', () => {
  test('Should leave short text as it is', () => {
    expect(truncateText('A short description', 50)).toBe('A short description')
  })

  test('Should cut long text at a word and add an ellipsis', () => {
    expect(truncateText('One two three four five', 14)).toBe('One two three…')
  })

  test('Should cut a long word with no spaces at the limit', () => {
    expect(truncateText('abcdefghijklmnop', 5)).toBe('abcde…')
  })

  test('Should not cut a character in two', () => {
    expect(truncateText('😀😀😀😀', 2)).toBe('😀😀…')
  })

  test('Should give an empty string for no text', () => {
    expect(truncateText(undefined, 10)).toBe('')
  })
})
