import { nameOrUnavailable } from '../admin-names.js'
import {
  listPageTitle,
  listPagination
} from '#/server/common/helpers/forms/list-pages.js'
import { readDeliveryGroup } from './delivery-group-documents.js'
import { deliveryGroupFields } from './delivery-group-fields.js'
import {
  deliveryGroupAddress,
  deliveryGroupsAddress
} from './delivery-group-paths.js'

const notGiven = 'Not given'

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
        organisationName: nameOrUnavailable(
          organisationNames,
          values.organisation
        ),
        description: values.description
      }
    }),
    pagination: listPagination(deliveryGroupsAddress, page, totalPages)
  }
}

export function buildDetailView({ resource, organisationNames, message }) {
  const values = readDeliveryGroup(resource)
  const shown = {
    name: values.name,
    organisation: nameOrUnavailable(organisationNames, values.organisation),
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
