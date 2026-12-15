const searchKey = 'peopleSearch'
const chosenKey = 'personChosen'
const registeredKey = 'personRegistered'

function isFoundPerson(person) {
  return (
    typeof person?.id === 'string' &&
    typeof person.name === 'string' &&
    (person.emailAddress === null || typeof person.emailAddress === 'string')
  )
}

export function rememberSearch(request, { searchText, results }) {
  request.yar.clear(chosenKey)
  request.yar.set(searchKey, { searchText, results })
}

export function readSearch(request) {
  const search = request.yar.get(searchKey)
  const isUsable =
    typeof search?.searchText === 'string' &&
    Array.isArray(search.results) &&
    search.results.every(isFoundPerson)

  return isUsable
    ? { searchText: search.searchText, results: search.results }
    : null
}

export function rememberChoice(request, id) {
  const person = readSearch(request)?.results.find(
    (candidate) => candidate.id === id
  )
  if (person === undefined) {
    return
  }

  request.yar.clear(searchKey)
  request.yar.set(chosenKey, { id: person.id, name: person.name })
}

export function readChosen(request) {
  const chosen = request.yar.get(chosenKey)
  return typeof chosen?.id === 'string' && typeof chosen.name === 'string'
    ? { id: chosen.id, name: chosen.name }
    : null
}

export function forgetPeople(request) {
  request.yar.clear(searchKey)
  request.yar.clear(chosenKey)
}

export function rememberRegistered(request, name) {
  forgetPeople(request)
  request.yar.set(registeredKey, { name })
}

export function takeRegistered(request) {
  const registered = request.yar.get(registeredKey, true)
  return typeof registered?.name === 'string' ? registered.name : null
}
