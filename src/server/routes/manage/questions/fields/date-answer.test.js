import { boxesOf, readDate } from './date-answer.js'

const dateName = 'the date the data asset was created'

function read(day, month, year) {
  return readDate({ day, month, year }, dateName)
}

describe('#readDate (the Dates pattern, UI-PAGES.md section 1, REG-AC-041, REG-AC-043)', () => {
  test.each([
    ['25', '11', '2026', '2026-11-25'],
    ['5', '3', '2024', '2024-03-05'],
    ['05', '03', '2024', '2024-03-05'],
    ['29', '2', '2024', '2024-02-29'],
    [' 25 ', ' 11 ', ' 2026 ', '2026-11-25'],
    ['1', 'nov', '2026', '2026-11-01'],
    ['1', 'Nov', '2026', '2026-11-01'],
    ['1', 'NOVEMBER', '2026', '2026-11-01'],
    ['1', 'sept', '2026', '2026-09-01'],
    ['31', 'Dec', '2026', '2026-12-31']
  ])(
    'Should accept %s %s %s as %s, with a month as a number or a name',
    (day, month, year, iso) => {
      expect(read(day, month, year)).toEqual({ status: 'valid', iso })
    }
  )

  test('Should say a date with nothing typed is blank, which the page decides to accept or refuse', () => {
    expect(read('', '', '')).toEqual({ status: 'blank' })
    expect(read(' ', ' ', ' ')).toEqual({ status: 'blank' })
    expect(readDate({}, dateName)).toEqual({ status: 'blank' })
  })

  test.each([
    ['', '11', '2026', 'must include a day', ['day']],
    ['25', '', '2026', 'must include a month', ['month']],
    ['25', '11', '', 'must include a year', ['year']],
    ['', '', '2026', 'must include a day and month', ['day', 'month']],
    ['', '11', '', 'must include a day and year', ['day', 'year']],
    ['25', '', '', 'must include a month and year', ['month', 'year']]
  ])(
    'Should say which part is missing, and mark only those boxes (%s %s %s)',
    (day, month, year, end, boxes) => {
      expect(read(day, month, year)).toEqual({
        status: 'invalid',
        message: `The date the data asset was created ${end}`,
        boxes
      })
    }
  )

  test.each([
    ['25', '11', '26'],
    ['25', '11', '202'],
    ['25', '11', '20266']
  ])(
    'Should say the year must include 4 numbers for %s %s %s, and mark the year',
    (day, month, year) => {
      expect(read(day, month, year)).toEqual({
        status: 'invalid',
        message: 'Year must include 4 numbers',
        boxes: ['year']
      })
    }
  )

  test.each([
    ['32', '11', '2026', ['day']],
    ['0', '11', '2026', ['day']],
    ['ab', '11', '2026', ['day']],
    ['25', '13', '2026', ['month']],
    ['25', '0', '2026', ['month']],
    ['25', 'Smarch', '2026', ['month']],
    ['25', 'ju', '2026', ['month']],
    ['25', '11', '0999', ['year']],
    ['25', '11', '20a6', ['year']],
    ['32', '13', '2026', ['day', 'month']]
  ])(
    'Should say it must be a real date for %s %s %s, and mark only the boxes at fault',
    (day, month, year, boxes) => {
      expect(read(day, month, year)).toEqual({
        status: 'invalid',
        message: 'The date the data asset was created must be a real date',
        boxes
      })
    }
  )

  test.each([
    ['31', '4', '2025'],
    ['30', '2', '2025'],
    ['29', '2', '2025'],
    ['29', '2', '2100']
  ])(
    'Should mark every box when each is fine but the date is not (%s %s %s)',
    (day, month, year) => {
      expect(read(day, month, year)).toEqual({
        status: 'invalid',
        message: 'The date the data asset was created must be a real date',
        boxes: ['day', 'month', 'year']
      })
    }
  )

  test('Should start the messages with the date name in capitals, whatever it is', () => {
    expect(
      readDate({ day: '', month: '1', year: '2026' }, 'the end of the period')
    ).toMatchObject({
      message: 'The end of the period must include a day'
    })
  })
})

describe('#boxesOf', () => {
  test('Should split a saved calendar date into its boxes, with no leading zero', () => {
    expect(boxesOf('2026-03-05')).toEqual({
      day: '5',
      month: '3',
      year: '2026'
    })
  })

  test.each([undefined, null, '', 'tomorrow', '2026-3-5', 20260305])(
    'Should leave the boxes empty for %s',
    (value) => {
      expect(boxesOf(value)).toEqual({ day: '', month: '', year: '' })
    }
  )
})
