export { organisationsPath } from '#/server/common/helpers/forms/api-paths.js'
export const organisationsAddress = '/admin/organisations'

export function organisationAddress(id) {
  return `${organisationsAddress}/${id}`
}
