import { nameNotAvailable, nameOrUnavailable } from './admin-names.js'

describe('#nameOrUnavailable', () => {
  const names = new Map([['A1', 'Example name']])

  test('Should give the name of a code or an ID that is in the list', () => {
    expect(nameOrUnavailable(names, 'A1')).toBe('Example name')
  })

  test('Should say "Name not available" for one that is not, and never show it', () => {
    expect(nameOrUnavailable(names, 'B2')).toBe(nameNotAvailable)
    expect(nameNotAvailable).toBe('Name not available')
  })
})
