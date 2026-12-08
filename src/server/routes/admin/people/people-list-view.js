import {
  indexIncluded,
  relatedOne
} from '#/server/common/helpers/catalogue-api/json-api.js'
import { buildMailtoLink } from '#/server/common/helpers/mailto-link.js'
import { nameNotAvailable } from '../admin-names.js'
import {
  listPageTitle,
  listPagination
} from '#/server/common/helpers/forms/list-pages.js'
import { findAddress, peopleAddress } from './people-paths.js'

/**
 * The list of registered people (UI-PAGES.md section 6.4): their names, email
 * addresses and organisations. The names and email addresses are Microsoft
 * Entra ID's, read by the API when the page is asked for, and the UI keeps no
 * copy of them. Where the directory can't answer, the page says so.
 */

const noLongerInDirectory = 'No longer in Microsoft Entra ID'

function nameOf(person) {
  switch (person.meta.directoryStatus) {
    case 'unavailable':
      return nameNotAvailable
    case 'notFound':
      return noLongerInDirectory
    default:
      return person.attributes.name ?? nameNotAvailable
  }
}

function emailOf(person) {
  const address = person.attributes.emailAddressReference
  return typeof address === 'string' && address !== ''
    ? { text: address, href: buildMailtoLink(address) }
    : null
}

/**
 * @param {object} options
 * @param {{ data: object[], included?: object[], meta: { page: { totalPages: number } } }} options.body
 * - one page of people, with their organisations included
 * @param {number} options.page
 */
export function buildPeopleListView({ body, page }) {
  const { totalPages } = body.meta.page
  const included = indexIncluded(body)

  return {
    pageTitle: listPageTitle('People', page, totalPages),
    registerHref: findAddress,
    people: body.data.map((person) => ({
      name: nameOf(person),
      email: emailOf(person),
      organisationName:
        relatedOne(person, 'organisation', included)?.name ?? nameNotAvailable
    })),
    pagination: listPagination(peopleAddress, page, totalPages)
  }
}
