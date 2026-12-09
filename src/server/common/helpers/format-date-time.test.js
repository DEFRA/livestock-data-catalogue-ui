import { formatLondonDateTime } from './format-date-time.js'

/**
 * A time as GOV.UK writes it (the style guide's "Dates" and "Times"): the day,
 * the month in words, the year, then the time in London as "10:38am", "5pm",
 * "midday" or "midnight", never "12pm", "12am" or "17:00".
 */

describe('#formatLondonDateTime', () => {
  test.each([
    ['2026-11-25T10:38:00.000Z', '25 November 2026, 10:38am'],
    ['2026-11-25T15:05:00.000Z', '25 November 2026, 3:05pm'],
    ['2026-11-25T09:00:00.000Z', '25 November 2026, 9am'],
    ['2026-11-25T17:00:00.000Z', '25 November 2026, 5pm'],
    ['2026-11-25T01:30:00.000Z', '25 November 2026, 1:30am'],
    ['2026-11-25T23:59:00.000Z', '25 November 2026, 11:59pm']
  ])('Should write %s in winter, when London is on UTC, as %s', (iso, text) => {
    expect(formatLondonDateTime(iso)).toBe(text)
  })

  test.each([
    ['2026-11-25T12:00:00.000Z', '25 November 2026, midday'],
    ['2026-11-25T00:00:00.000Z', '25 November 2026, midnight']
  ])('Should say midday and midnight, not 12pm and 12am: %s', (iso, text) => {
    expect(formatLondonDateTime(iso)).toBe(text)
  })

  test('Should say 12:30pm and 12:15am as they are, because only the hour on the hour has a word', () => {
    expect(formatLondonDateTime('2026-11-25T12:30:00.000Z')).toBe(
      '25 November 2026, 12:30pm'
    )
    expect(formatLondonDateTime('2026-11-25T00:15:00.000Z')).toBe(
      '25 November 2026, 12:15am'
    )
  })

  test('Should use the time in London, which is an hour ahead of UTC in summer', () => {
    expect(formatLondonDateTime('2026-07-01T09:38:00.000Z')).toBe(
      '1 July 2026, 10:38am'
    )
    expect(formatLondonDateTime('2026-06-30T23:30:00.000Z')).toBe(
      '1 July 2026, 12:30am'
    )
    expect(formatLondonDateTime('2026-06-30T23:00:00.000Z')).toBe(
      '1 July 2026, midnight'
    )
  })

  test('Should write a day with one digit without a leading 0', () => {
    expect(formatLondonDateTime('2026-03-05T10:00:00.000Z')).toBe(
      '5 March 2026, 10am'
    )
  })

  test.each([undefined, null, '', 'not a time', 7, {}, '2026-13-45T10:00:00Z'])(
    'Should give nothing for %s, so the page leaves the time out instead of failing',
    (value) => {
      expect(formatLondonDateTime(value)).toBeUndefined()
    }
  )
})
