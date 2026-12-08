import {
  forgetPeople,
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
    store,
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
      results: [first, second]
    })
    expect(readChosen(request)).toBeNull()
  })

  test('Should keep nothing until there is a search', () => {
    const request = fakeRequest()

    expect(readSearch(request)).toBeNull()
    expect(readChosen(request)).toBeNull()
  })

  test('Should keep only the person chosen, and forget the search and the others', () => {
    const request = fakeRequest()
    rememberSearch(request, { searchText: 'Person', results: [first, second] })

    rememberChoice(request, second.id)

    expect(readChosen(request)).toEqual({ id: second.id, name: second.name })
    expect(readSearch(request)).toBeNull()
    expect(JSON.stringify([...request.store])).not.toContain(first.id)
    expect(JSON.stringify([...request.store])).not.toContain(first.name)
    expect(JSON.stringify([...request.store])).not.toContain(first.emailAddress)
  })

  test('Should keep no email address of the person chosen', () => {
    const request = fakeRequest()
    rememberSearch(request, { searchText: 'Person', results: [first] })

    rememberChoice(request, first.id)

    expect(request.store.get('personChosen')).toEqual({
      id: first.id,
      name: first.name
    })
  })

  test('Should keep nobody for someone who was not found, and for no search, and leave the search', () => {
    const request = fakeRequest()
    rememberChoice(request, first.id)
    expect(readChosen(request)).toBeNull()

    rememberSearch(request, { searchText: 'Person', results: [first] })
    rememberChoice(request, 'aaaaaaaa-0000-4000-8000-0000000000ff')

    expect(readChosen(request)).toBeNull()
    expect(readSearch(request)).not.toBeNull()
  })

  test('Should replace the people found, and forget the person chosen, with a new search', () => {
    const request = fakeRequest()
    rememberSearch(request, { searchText: 'Person', results: [first] })
    rememberChoice(request, first.id)

    rememberSearch(request, { searchText: 'Other', results: [second] })

    expect(readSearch(request)).toEqual({
      searchText: 'Other',
      results: [second]
    })
    expect(readChosen(request)).toBeNull()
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
      {
        searchText: 'a',
        results: [{ id: 'x', name: 'x', emailAddress: 5 }]
      }
    ]
  ])('Should not use a search with %s', (_name, search) => {
    const request = fakeRequest()
    request.yar.set('peopleSearch', search)

    expect(readSearch(request)).toBeNull()
  })

  test.each([
    ['nothing', undefined],
    ['text', 'text'],
    ['a person with no name', { id: 'x' }],
    ['a person with no ID', { name: 'x' }]
  ])('Should not use a person chosen that is %s', (_name, chosen) => {
    const request = fakeRequest()
    request.yar.set('personChosen', chosen)

    expect(readChosen(request)).toBeNull()
  })

  test('Should forget the search and the person chosen, and keep the name registered for the outcome page once', () => {
    const request = fakeRequest()
    rememberSearch(request, { searchText: 'Person', results: [first] })
    rememberChoice(request, first.id)

    rememberRegistered(request, first.name)

    expect(readSearch(request)).toBeNull()
    expect(readChosen(request)).toBeNull()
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

  test('Should forget the search and the person chosen', () => {
    const request = fakeRequest()
    rememberSearch(request, { searchText: 'Person', results: [first] })
    forgetPeople(request)
    rememberSearch(request, { searchText: 'Person', results: [first] })
    rememberChoice(request, first.id)
    rememberSearch(request, { searchText: 'Person', results: [first] })

    forgetPeople(request)

    expect(readSearch(request)).toBeNull()
    expect(readChosen(request)).toBeNull()
  })
})
