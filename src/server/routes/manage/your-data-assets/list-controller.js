import { dataAssetListDocument } from '#/server/common/helpers/catalogue-api/response-schemas.js'
import { referenceNames } from '#/server/common/helpers/data-assets/names.js'
import {
  isPastLastPage,
  listQuerySchema,
  readPageNumber,
  redirectTo
} from '#/server/common/helpers/forms/list-pages.js'
import { manageAddress } from '../manage-paths.js'
import { managerOptions } from '../manage-route.js'
import { buildListView } from './list-view.js'

const dataAssetsPath = '/v1/data-assets'

/**
 * Your data assets (UI-PAGES.md section 5.1): the data assets the user manages,
 * in any publication state, drafts first and then by title as the API sorts
 * them, 10 to a page. A page number that isn't one, or is past the last page,
 * goes back to page 1.
 */
export const yourDataAssetsController = {
  method: 'GET',
  path: manageAddress,
  options: managerOptions({ query: listQuerySchema }),
  async handler(request, h) {
    const page = readPageNumber(request.query.page)
    if (page === null) {
      return redirectTo(h, manageAddress)
    }

    const client = request.catalogueApi
    const [{ body }, stateNames] = await Promise.all([
      client.get(dataAssetsPath, {
        query: { 'filter[managed]': 'true', 'page[number]': page },
        schema: dataAssetListDocument
      }),
      referenceNames(client, 'publicationStates')
    ])
    if (isPastLastPage(page, body.meta.page.totalPages)) {
      return redirectTo(h, manageAddress)
    }

    return h.view(
      'manage/your-data-assets/list',
      buildListView({
        body,
        stateNames,
        page,
        canCreate: request.app.userCapabilities.canCreateDataAssets
      })
    )
  }
}
