/**
 * The addresses of the people pages and of their API calls (UI-PAGES.md
 * section 6.4). No name or email address is ever part of one.
 */

export const peopleAddress = '/admin/people'
export const findAddress = `${peopleAddress}/find`
export const resultsAddress = `${findAddress}/results`
export const registerAddress = `${peopleAddress}/register`
export const registeredAddress = `${peopleAddress}/registered`

export const peoplePath = '/v1/people'
export const directorySearchPath = '/v1/directory-users/searches'
