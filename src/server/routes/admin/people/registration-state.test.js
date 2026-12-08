import {
  forgetSearch,
  readChosen,
  readSearch,
  rememberChoice,
  rememberRegistered,
  rememberSearch,
  takeRegistered
} from './registration-state.js'

const first = {
  id: 'aaaaaaaa-0000-4000-8000-000000000001',
  name: 'First Person',
  emailAddress: 'first@example.gov.uk'
}
const second = {
  id: 'aaaaaaaa-0000-4000-8000-000000000002',
  name: 'Second Person',
  emailAddress: null
}

function fakeRequest() {
  const store = new Map()
  return {
    yar: {
      set: (key, value) => store.set(key, value),
      get: (key, clear) => {
        const value = store.get(key)
        if (clear) {
          store.delete(key)
        }
        return value
      },
      clear: (key) => store.delete(key)
    }
  }
}

describe('Registering a person: what the session keeps', () => {
  test('Should keep the words typed and the people found, with nobody chosen', () => {
    const request = fakeRequest()

    rememberSearch(request, { searchText: 'Person', results: [first, second] })

    expect(readSearch(request)).toEqual({
      searchText: 'Person',
      results: [first, second],
      chosenId: null
    })
    expect(readChosen(request)).toBeNull()
  })

  test('Should keep nothing until there is a search', () => {
    const request = fakeRequest()

    expect(readSearch(request)).toBeNull()
    expect(readChosen(request)).toBeNull()
  })

  test('Should keep which of the people found was chosen', () => {
    const request = fakeRequest()
    rememberSearch(request, { searchText: 'Person', results: [first, second] })

    rememberChoice(request, second.id)

    expect(readChosen(request)).toEqual(second)
    expect(readSearch(request).chosenId).toBe(second.id)
  })

  test('Should keep nobody for someone who was not found, and for no search', () => {
    const request = fakeRequest()
    rememberChoice(request, first.id)
    rememberSearch(request, { searchText: 'Person', results: [first] })
    rememberChoice(request, first.id)

    rememberChoice(request, 'aaaaaaaa-0000-4000-8000-0000000000ff')

    expect(readChosen(request)).toBeNull()
  })

  test('Should replace the people found, and the choice, with a new search', () => {
    const request = fakeRequest()
    rememberSearch(request, { searchText: 'Person', results: [first] })
    rememberChoice(request, first.id)

    rememberSearch(request, { searchText: 'Other', results: [second] })

    expect(readSearch(request)).toEqual({
      searchText: 'Other',
      results: [second],
      chosenId: null
    })
  })

  test.each([
    ['no words', { results: [first] }],
    ['words that are not text', { searchText: 1, results: [first] }],
    ['no people', { searchText: 'a' }],
    ['people that are not a list', { searchText: 'a', results: 'x' }],
    [
      'a person with no name',
      { searchText: 'a', results: [{ id: 'x', emailAddress: null }] }
    ],
    [
      'a person with no ID',
      { searchText: 'a', results: [{ name: 'x', emailAddress: null }] }
    ],
    [
      'a person with an email address that is not text',
      { searchText: 'a', results: [{ id: 'x', name: 'x', emailAddress: 5 }] }
    ]
  ])('Should not use a search with %s', (_name, search) => {
    const request = fakeRequest()
    request.yar.set('peopleSearch', search)

    expect(readSearch(request)).toBeNull()
  })

  test('Should forget the search, and keep the name registered for the outcome page once', () => {
    const request = fakeRequest()
    rememberSearch(request, { searchText: 'Person', results: [first] })

    rememberRegistered(request, first.name)

    expect(readSearch(request)).toBeNull()
    expect(takeRegistered(request)).toBe(first.name)
    expect(takeRegistered(request)).toBeNull()
  })

  test('Should give no name registered when nobody was', () => {
    expect(takeRegistered(fakeRequest())).toBeNull()
  })

  test.each([[42], ['text'], [{ name: 1 }]])(
    'Should give no name registered for %j',
    (value) => {
      const request = fakeRequest()
      request.yar.set('personRegistered', value)

      expect(takeRegistered(request)).toBeNull()
    }
  )

  test('Should forget the search', () => {
    const request = fakeRequest()
    rememberSearch(request, { searchText: 'Person', results: [first] })

    forgetSearch(request)

    expect(readSearch(request)).toBeNull()
  })
})
