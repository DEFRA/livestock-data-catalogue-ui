/**
 * What the administrator's registration of a person keeps between pages
 * (UI-PAGES.md section 6.4, UD10, UD23), in their server-side session and
 * nowhere else:
 *
 * - the name they typed, and the people Microsoft Entra ID found, with their
 *   Object IDs, names and email addresses, from the search until the person is
 *   registered, a new search replaces them, or the session ends (signing out
 *   or in resets it). The chosen person must be one of these, so an Object ID
 *   in a form is never trusted on its own;
 * - the name of the person just registered, for the outcome page, which shows
 *   it once.
 *
 * The name goes from the browser to the UI in a POST form and from the UI to
 * the API in a POST body, so it is in no address and no log.
 */

const searchKey = 'peopleSearch'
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
 * Keeps the words typed and the people found, in place of any earlier search.
 * @param {import('@hapi/hapi').Request} request
 * @param {object} search
 * @param {string} search.searchText
 * @param {FoundPerson[]} search.results
 */
export function rememberSearch(request, { searchText, results }) {
  request.yar.set(searchKey, { searchText, results, chosenId: null })
}

/**
 * The search kept for this user, or null when there is none.
 * @param {import('@hapi/hapi').Request} request
 * @returns {{ searchText: string, results: FoundPerson[], chosenId: string|null }|null}
 */
export function readSearch(request) {
  const search = request.yar.get(searchKey)
  const isUsable =
    typeof search?.searchText === 'string' &&
    Array.isArray(search.results) &&
    search.results.every(isFoundPerson)

  return isUsable ? { ...search, chosenId: search.chosenId ?? null } : null
}

/**
 * Keeps which of the people found the user chose. Only one of them can be
 * chosen: anything else keeps no choice.
 * @param {import('@hapi/hapi').Request} request
 * @param {string} id - an Object ID
 */
export function rememberChoice(request, id) {
  const search = readSearch(request)
  if (search === null) {
    return
  }

  const isFound = search.results.some((person) => person.id === id)
  request.yar.set(searchKey, { ...search, chosenId: isFound ? id : null })
}

/**
 * The person the user chose from the people found, or null.
 * @param {import('@hapi/hapi').Request} request
 * @returns {FoundPerson|null}
 */
export function readChosen(request) {
  const search = readSearch(request)
  return search?.results.find((person) => person.id === search.chosenId) ?? null
}

/**
 * Forgets the search and keeps the name of the person registered, for the
 * outcome page to show once.
 * @param {import('@hapi/hapi').Request} request
 * @param {string} name
 */
export function rememberRegistered(request, name) {
  request.yar.clear(searchKey)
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

/**
 * Forgets the search, for when the person can't be registered (not in the
 * directory any more) and the results are out of date.
 * @param {import('@hapi/hapi').Request} request
 */
export function forgetSearch(request) {
  request.yar.clear(searchKey)
}
