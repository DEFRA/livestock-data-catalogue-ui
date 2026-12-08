import { isCurrentOn, todayInLondon } from './london-date.js'

describe('#todayInLondon', () => {
  test.each([
    ['2026-12-08T12:00:00Z', '2026-12-08'],
    ['2026-12-08T00:00:00Z', '2026-12-08'],
    ['2026-12-08T23:59:59Z', '2026-12-08']
  ])(
    'Should give the same day in winter, when London is on UTC: %s',
    (now, expected) => {
      expect(todayInLondon(new Date(now))).toBe(expected)
    }
  )

  test('Should give the next day in London when it is already past midnight there in summer time', () => {
    expect(todayInLondon(new Date('2026-06-30T23:30:00Z'))).toBe('2026-07-01')
    expect(todayInLondon(new Date('2026-06-30T22:59:59Z'))).toBe('2026-06-30')
  })

  test('Should give today when no time is given', () => {
    expect(todayInLondon()).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })
})

describe('#isCurrentOn', () => {
  const today = '2026-12-08'

  test.each([
    ['started in the past, with no end', { effectiveFromDate: '2026-01-15' }],
    [
      'started in the past, with an empty end',
      { effectiveFromDate: '2026-01-15', effectiveToDate: null }
    ],
    ['starts today', { effectiveFromDate: today }],
    [
      'ends today, so it still counts today',
      { effectiveFromDate: '2026-01-15', effectiveToDate: today }
    ],
    [
      'ends in the future',
      { effectiveFromDate: '2026-01-15', effectiveToDate: '2999-01-01' }
    ]
  ])('Should count a responsibility that %s', (_scenario, period) => {
    expect(isCurrentOn(period, today)).toBe(true)
  })

  test.each([
    [
      'ended yesterday',
      { effectiveFromDate: '2026-01-15', effectiveToDate: '2026-12-07' }
    ],
    ['starts tomorrow', { effectiveFromDate: '2026-12-09' }],
    ['was withdrawn', { effectiveFromDate: '2026-01-15', withdrawnFlag: true }],
    ['has no start date', {}],
    ['has a start that is not a date', { effectiveFromDate: 'soon' }],
    [
      'has an end that is not a date',
      { effectiveFromDate: '2026-01-15', effectiveToDate: 'later' }
    ]
  ])('Should not count a responsibility that %s', (_scenario, period) => {
    expect(isCurrentOn(period, today)).toBe(false)
  })
})
