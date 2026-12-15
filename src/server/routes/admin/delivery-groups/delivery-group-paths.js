export const deliveryGroupsPath = '/v1/delivery-groups'
export const deliveryGroupsAddress = '/admin/delivery-groups'

export function deliveryGroupAddress(id) {
  return `${deliveryGroupsAddress}/${id}`
}
