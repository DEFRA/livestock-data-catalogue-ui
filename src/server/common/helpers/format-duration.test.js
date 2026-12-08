import { formatDuration } from './format-duration.js'

const minute = 60000
const hour = 60 * minute
const day = 24 * hour

describe('#formatDuration', () => {
  test.each([
    [4 * hour, '4 hours'],
    [hour, '1 hour'],
    [21 * hour, '21 hours'],
    [day, '24 hours'],
    [30 * minute, '30 minutes'],
    [minute, '1 minute'],
    [10 * minute, '10 minutes'],
    [90 * minute, '90 minutes'],
    [45000, '45 seconds'],
    [1000, '1 second']
  ])('Should write %d milliseconds as %s', (milliseconds, expected) => {
    expect(formatDuration(milliseconds)).toBe(expected)
  })

  test.each([0, -1000, 1500, Number.NaN, '4 hours', null, undefined])(
    'Should refuse %j, which is not a whole number of seconds above zero',
    (milliseconds) => {
      expect(() => formatDuration(milliseconds)).toThrow(
        'A duration must be a whole number of seconds above zero'
      )
    }
  )
})
