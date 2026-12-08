import {
  rememberPublished,
  shownForMilliseconds,
  takePublished
} from './publish-state.js'

const otherIdentifier = 'DA11116'

function requestWithSession() {
  const store = new Map()
  return {
    yar: {
      get: (key) => store.get(key),
      set: (key, value) => store.set(key, value),
      clear: (key) => store.delete(key)
    },
    store
  }
}

describe('What publishing keeps for the confirmation page', () => {
  test('Should say the user has just published the data asset, once', () => {
    const request = requestWithSession()
    rememberPublished(request, 'DA11115')

    expect(takePublished(request, 'DA11115')).toBe(true)
    expect(takePublished(request, 'DA11115')).toBe(false)
  })

  test('Should keep only the identifier and when, nothing the user typed', () => {
    const request = requestWithSession()
    rememberPublished(request, 'DA11115', 1000)

    expect([...request.store.values()]).toEqual([
      { identifier: 'DA11115', at: 1000 }
    ])
  })

  describe('The 2 minutes it is shown for', () => {
    const start = 1_000_000

    test('Should show it at the last moment of the 2 minutes', () => {
      const request = requestWithSession()
      rememberPublished(request, 'DA11115', start)

      expect(
        takePublished(request, 'DA11115', start + shownForMilliseconds)
      ).toBe(true)
    })

    test('Should ignore it after the 2 minutes, and forget it', () => {
      const request = requestWithSession()
      rememberPublished(request, 'DA11115', start)

      expect(
        takePublished(request, 'DA11115', start + shownForMilliseconds + 1)
      ).toBe(false)
      expect(request.store.size).toBe(0)
      expect(takePublished(request, 'DA11115', start)).toBe(false)
    })

    test('Should ignore what was kept with no time, or a time that is not a number', () => {
      const request = requestWithSession()
      request.yar.set('dataAssetPublished', { identifier: 'DA11115' })
      expect(takePublished(request, 'DA11115')).toBe(false)

      request.yar.set('dataAssetPublished', {
        identifier: 'DA11115',
        at: '1000'
      })
      expect(takePublished(request, 'DA11115')).toBe(false)
    })

    test('Should be 2 minutes', () => {
      expect(shownForMilliseconds).toBe(120_000)
    })
  })

  test('Should say nothing for a user who has not published', () => {
    expect(takePublished(requestWithSession(), 'DA11115')).toBe(false)
  })

  test('Should not confirm another data asset, and keep what it has for the right one', () => {
    const request = requestWithSession()
    rememberPublished(request, 'DA11115')

    expect(takePublished(request, otherIdentifier)).toBe(false)
    expect(takePublished(request, 'DA11115')).toBe(true)
  })

  test('Should keep the last one published when the user publishes another', () => {
    const request = requestWithSession()
    rememberPublished(request, 'DA11115')
    rememberPublished(request, otherIdentifier)

    expect(takePublished(request, 'DA11115')).toBe(false)
    expect(takePublished(request, otherIdentifier)).toBe(true)
  })
})
