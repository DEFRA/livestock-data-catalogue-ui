/**
 * The addresses of the delivery group pages and of their API calls.
 */

export const deliveryGroupsPath = '/v1/delivery-groups'
export const deliveryGroupsAddress = '/admin/delivery-groups'

/**
 * @param {string} id - a delivery group's ID, from a validated address
 * @returns {string} the delivery group's page
 */
export function deliveryGroupAddress(id) {
  return `${deliveryGroupsAddress}/${id}`
}
