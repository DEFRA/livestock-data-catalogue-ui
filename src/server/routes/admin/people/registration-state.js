/**
 * What the administrator's registration of a person keeps between pages
 * (UI-PAGES.md section 6.4, UD10, UD23), in their server-side session and
 * nowhere else, and no more than the next page needs:
 *
 * - from the search to the choice: the name they typed, and the people
 *   Microsoft Entra ID found, with their Object IDs, names and email
 *   addresses. The chosen person must be one of these, so an Object ID in a
 *   form is never trusted on its own;
 * - from the choice to the registration: only the person chosen, with their
 *   Object ID and name. The search and the other people found are forgotten
 *   as soon as one is chosen;
 * - after registering: the name of the person just registered, for the outcome
 *   page, which shows it once.
 *
 * Starting a new search, reaching the page to find someone, registering, and a
 * person who can't be registered all forget what came before, and the session
 * ends with signing out or in. The name goes from the browser to the UI in a
 * POST form and from the UI to the API in a POST body, so it is in no address
 * and no log.
 */

const searchKey = 'peopleSearch'
const chosenKey = 'personChosen'
const registeredKey = 'personRegistered'

/**
 * @typedef {object} FoundPerson
 * @property {string} id - their Microsoft Entra ID Object ID
 * @property {string} name
 * @property {string|null} emailAddress
 */

function isFoundPerson(person) {
  return (
    typeof person?.id === 'string' &&
    typeof person.name === 'string' &&
    (person.emailAddress === null || typeof person.emailAddress === 'string')
  )
}

/**
 * Keeps the words typed and the people found, in place of anything kept
 * before.
 * @param {import('@hapi/hapi').Request} request
 * @param {object} search
 * @param {string} search.searchText
 * @param {FoundPerson[]} search.results
 */
export function rememberSearch(request, { searchText, results }) {
  request.yar.clear(chosenKey)
  request.yar.set(searchKey, { searchText, results })
}

/**
 * The search kept for this user, or null when there is none.
 * @param {import('@hapi/hapi').Request} request
 * @returns {{ searchText: string, results: FoundPerson[] }|null}
 */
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

/**
 * Keeps which of the people found the user chose, and only that person: the
 * search and the others are forgotten. Anyone who wasn't found keeps nothing.
 * @param {import('@hapi/hapi').Request} request
 * @param {string} id - an Object ID
 */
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

/**
 * The person the user chose, or null.
 * @param {import('@hapi/hapi').Request} request
 * @returns {{ id: string, name: string }|null}
 */
export function readChosen(request) {
  const chosen = request.yar.get(chosenKey)
  return typeof chosen?.id === 'string' && typeof chosen.name === 'string'
    ? { id: chosen.id, name: chosen.name }
    : null
}

/**
 * Forgets the search and the person chosen: when the user starts again, or
 * the person can't be registered and what was found is out of date.
 * @param {import('@hapi/hapi').Request} request
 */
export function forgetPeople(request) {
  request.yar.clear(searchKey)
  request.yar.clear(chosenKey)
}

/**
 * Forgets the search and the person chosen, and keeps the name of the person
 * registered, for the outcome page to show once.
 * @param {import('@hapi/hapi').Request} request
 * @param {string} name
 */
export function rememberRegistered(request, name) {
  forgetPeople(request)
  request.yar.set(registeredKey, { name })
}

/**
 * The name of the person who has just been registered, which is then
 * forgotten, so the outcome page shows only straight after registering.
 * @param {import('@hapi/hapi').Request} request
 * @returns {string|null}
 */
export function takeRegistered(request) {
  const registered = request.yar.get(registeredKey, true)
  return typeof registered?.name === 'string' ? registered.name : null
}
