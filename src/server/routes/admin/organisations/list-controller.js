import { organisationListDocument } from '#/server/common/helpers/catalogue-api/response-schemas.js'
import {
  recordNames,
  referenceNames
} from '#/server/common/helpers/data-assets/names.js'
import { takeMessage } from '../admin-message.js'
import {
  isPastLastPage,
  listQuerySchema,
  readPageNumber,
  redirectTo
} from '#/server/common/helpers/forms/list-pages.js'
import { adminOptions } from '../admin-route.js'
import { buildListView } from './organisation-list-view.js'
import {
  organisationsAddress,
  organisationsPath
} from './organisation-paths.js'

/**
 * The list of organisations (UI-PAGES.md section 6.2): every organisation by
 * name, 10 to a page, with the success message of the last save. A page number
 * that isn't one, or is past the last page, goes back to page 1.
 */
export const organisationListController = {
  method: 'GET',
  path: organisationsAddress,
  options: adminOptions({ query: listQuerySchema }),
  async handler(request, h) {
    const page = readPageNumber(request.query.page)
    if (page === null) {
      return redirectTo(h, organisationsAddress)
    }

    const client = request.catalogueApi
    const [{ body }, typeNames, names] = await Promise.all([
      client.get(organisationsPath, {
        query: { 'page[number]': page },
        schema: organisationListDocument
      }),
      referenceNames(client, 'organisationTypes'),
      recordNames(client, organisationsPath)
    ])
    if (isPastLastPage(page, body.meta.page.totalPages)) {
      return redirectTo(h, organisationsAddress)
    }

    return h.view(
      'admin/organisations/list',
      buildListView({
        body,
        typeNames,
        names,
        page,
        message: takeMessage(request)
      })
    )
  }
}
