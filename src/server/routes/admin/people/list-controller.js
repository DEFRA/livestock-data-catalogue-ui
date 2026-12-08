import { personListDocument } from '#/server/common/helpers/catalogue-api/response-schemas.js'
import {
  isPastLastPage,
  listQuerySchema,
  readPageNumber,
  redirectTo
} from '#/server/common/helpers/forms/list-pages.js'
import { adminOptions } from '../admin-route.js'
import { buildPeopleListView } from './people-list-view.js'
import { peopleAddress, peoplePath } from './people-paths.js'

/**
 * The list of registered people (UI-PAGES.md section 6.4), 10 to a page. A page
 * number that isn't one, or is past the last page, goes back to page 1.
 */
export const peopleListController = {
  method: 'GET',
  path: peopleAddress,
  options: adminOptions({ query: listQuerySchema }),
  async handler(request, h) {
    const page = readPageNumber(request.query.page)
    if (page === null) {
      return redirectTo(h, peopleAddress)
    }

    const { body } = await request.catalogueApi.get(peoplePath, {
      query: { include: 'organisation', 'page[number]': page },
      schema: personListDocument
    })
    if (isPastLastPage(page, body.meta.page.totalPages)) {
      return redirectTo(h, peopleAddress)
    }

    return h.view('admin/people/list', buildPeopleListView({ body, page }))
  }
}
