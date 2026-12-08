import { rememberPublished, takePublished } from './publish-state.js'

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

  test('Should keep only the identifier, nothing the user typed', () => {
    const request = requestWithSession()
    rememberPublished(request, 'DA11115')

    expect([...request.store.values()]).toEqual([{ identifier: 'DA11115' }])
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
