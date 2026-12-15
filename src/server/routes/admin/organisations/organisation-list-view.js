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

export function parentName(parentId, names) {
  return parentId === noParent ? 'None' : nameOrUnavailable(names, parentId)
}

export function typeName(code, typeNames) {
  return nameOrUnavailable(typeNames, code)
}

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
