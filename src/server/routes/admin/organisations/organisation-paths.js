/**
 * The addresses of the organisation pages and of their API calls.
 */

export { organisationsPath } from '#/server/common/helpers/forms/api-paths.js'
export const organisationsAddress = '/admin/organisations'

/**
 * @param {string} id - an organisation's ID, from a validated address
 * @returns {string} the organisation's page
 */
export function organisationAddress(id) {
  return `${organisationsAddress}/${id}`
}
