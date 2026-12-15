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
