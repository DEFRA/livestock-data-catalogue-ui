import { listPageTitle, listPagination } from '../admin-pages.js'
import { nameNotAvailable } from '../organisations/organisation-list-view.js'
import { readDeliveryGroup } from './delivery-group-documents.js'
import { deliveryGroupFields } from './delivery-group-fields.js'
import {
  deliveryGroupAddress,
  deliveryGroupsAddress
} from './delivery-group-paths.js'

/**
 * What the delivery group pages show (UI-PAGES.md section 6.3): the list and
 * one delivery group. The organisation is shown by name, never by its ID; a
 * name that isn't there says so.
 */

const notGiven = 'Not given'

function organisationName(id, names) {
  return names.get(id) ?? nameNotAvailable
}

/**
 * @param {object} options
 * @param {{ data: object[], meta: { page: { totalPages: number } } }} options.body
 * - one page of delivery groups
 * @param {Map<string, string>} options.organisationNames
 * @param {number} options.page
 * @param {string|null} options.message
 */
export function buildListView({ body, organisationNames, page, message }) {
  const { totalPages } = body.meta.page

  return {
    pageTitle: listPageTitle('Delivery groups', page, totalPages),
    message,
    addHref: `${deliveryGroupsAddress}/add`,
    deliveryGroups: body.data.map((resource) => {
      const values = readDeliveryGroup(resource)
      return {
        href: deliveryGroupAddress(resource.id),
        name: values.name,
        organisationName: organisationName(
          values.organisation,
          organisationNames
        ),
        description: values.description
      }
    }),
    pagination: listPagination(deliveryGroupsAddress, page, totalPages)
  }
}

/**
 * One delivery group's page: a summary list with a Change link for the name
 * and the description, and none for the organisation, which never changes.
 * @param {object} options
 * @param {object} options.resource - the delivery group, from the API
 * @param {Map<string, string>} options.organisationNames
 * @param {string|null} options.message
 */
export function buildDetailView({ resource, organisationNames, message }) {
  const values = readDeliveryGroup(resource)
  const shown = {
    name: values.name,
    organisation: organisationName(values.organisation, organisationNames),
    description: values.description === '' ? notGiven : values.description
  }
  const address = deliveryGroupAddress(resource.id)

  return {
    pageTitle: values.name,
    name: values.name,
    message,
    backHref: deliveryGroupsAddress,
    rows: deliveryGroupFields.map(({ id, slug, summaryKey }) => ({
      key: summaryKey,
      text: shown[id],
      ...(slug === undefined ? {} : { changeHref: `${address}/${slug}` })
    }))
  }
}
