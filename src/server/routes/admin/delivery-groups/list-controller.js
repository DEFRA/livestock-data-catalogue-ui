import { deliveryGroupListDocument } from '#/server/common/helpers/catalogue-api/response-schemas.js'
import { recordNames } from '#/server/common/helpers/data-assets/names.js'
import { takeMessage } from '../admin-message.js'
import {
  isPastLastPage,
  listQuerySchema,
  readPageNumber,
  redirectTo
} from '#/server/common/helpers/forms/list-pages.js'
import { adminOptions } from '../admin-route.js'
import { organisationsPath } from '#/server/common/helpers/forms/api-paths.js'
import {
  deliveryGroupsAddress,
  deliveryGroupsPath
} from './delivery-group-paths.js'
import { buildListView } from './delivery-group-view.js'

/**
 * The list of delivery groups (UI-PAGES.md section 6.3): every delivery group
 * by name, 10 to a page, with the success message of the last save. A page
 * number that isn't one, or is past the last page, goes back to page 1.
 */
export const deliveryGroupListController = {
  method: 'GET',
  path: deliveryGroupsAddress,
  options: adminOptions({ query: listQuerySchema }),
  async handler(request, h) {
    const page = readPageNumber(request.query.page)
    if (page === null) {
      return redirectTo(h, deliveryGroupsAddress)
    }

    const client = request.catalogueApi
    const [{ body }, organisationNames] = await Promise.all([
      client.get(deliveryGroupsPath, {
        query: { 'page[number]': page },
        schema: deliveryGroupListDocument
      }),
      recordNames(client, organisationsPath)
    ])
    if (isPastLastPage(page, body.meta.page.totalPages)) {
      return redirectTo(h, deliveryGroupsAddress)
    }

    return h.view(
      'admin/delivery-groups/list',
      buildListView({
        body,
        organisationNames,
        page,
        message: takeMessage(request)
      })
    )
  }
}
