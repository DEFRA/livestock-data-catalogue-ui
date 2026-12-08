import { nameOrUnavailable } from '../admin-names.js'
import {
  listPagination,
  listPageTitle
} from '#/server/common/helpers/forms/list-pages.js'
import { noParent } from './organisation-fields.js'
import { readOrganisation } from './organisation-documents.js'
import {
  organisationAddress,
  organisationsAddress
} from './organisation-paths.js'

/**
 * What the organisation pages show (UI-PAGES.md section 6.2): the list and
 * one organisation. Names come from the lists the API keeps; a name that isn't
 * there says so, and a code is never shown.
 */

/**
 * @param {string} parentId - an organisation's ID, or `none`
 * @param {Map<string, string>} names - the names of every organisation
 */
export function parentName(parentId, names) {
  return parentId === noParent ? 'None' : nameOrUnavailable(names, parentId)
}

/**
 * @param {string} code - an organisation type's code
 * @param {Map<string, string>} typeNames
 */
export function typeName(code, typeNames) {
  return nameOrUnavailable(typeNames, code)
}

/**
 * @param {object} options
 * @param {{ data: object[], meta: { page: { totalPages: number } } }} options.body
 * - one page of organisations
 * @param {Map<string, string>} options.typeNames
 * @param {Map<string, string>} options.names
 * @param {number} options.page
 * @param {string|null} options.message
 */
export function buildListView({ body, typeNames, names, page, message }) {
  const { totalPages } = body.meta.page

  return {
    pageTitle: listPageTitle('Organisations', page, totalPages),
    message,
    addHref: `${organisationsAddress}/add`,
    organisations: body.data.map((resource) => {
      const values = readOrganisation(resource)
      return {
        href: organisationAddress(resource.id),
        name: values.name,
        abbreviatedName: values.abbreviatedName,
        typeName: typeName(values.organisationType, typeNames),
        parentName: parentName(values.parentOrganisation, names)
      }
    }),
    pagination: listPagination(organisationsAddress, page, totalPages)
  }
}
