import { dataAssetChangeListDocument } from '#/server/common/helpers/catalogue-api/response-schemas.js'
import { dataAssetPath } from '#/server/common/helpers/catalogue-api/path-patterns.js'
import {
  isPastLastPage,
  listQuerySchema,
  readPageNumber,
  redirectTo
} from '#/server/common/helpers/forms/list-pages.js'
import { manageAddress } from '../manage-paths.js'
import { assertCanManage, dataAssetOptions } from '../manage-route.js'
import { readManagedDataAsset } from '../sections/read-managed-data-asset.js'
import {
  buildHistoryView,
  historyAddress,
  historyPath
} from './history-view.js'

/**
 * The change history (UI-PAGES.md section 5.17, journeys 2 and 3 criteria 22 and
 * 23, CAT-NFR-025): every material change to the data asset and every action on
 * it, newest first, 10 to a page, with when, what changed, and who made it (their
 * name from Microsoft Entra ID, and the role they acted in). For managers, in
 * every state; anyone else sees "Page not found", for a data asset they can't see
 * too.
 *
 * The data asset is read first, and who may see the page checked, before the
 * history is read, so the history, which holds people's names, is never asked for
 * on behalf of someone who doesn't manage the data asset. A page number that
 * isn't one, or is past the last page, goes back to page 1.
 */
export const historyController = {
  method: 'GET',
  path: `${manageAddress}/{identifier}/${historyPath}`,
  options: dataAssetOptions({ query: listQuerySchema }),
  async handler(request, h) {
    const { identifier } = request.params
    const address = historyAddress(identifier)
    const page = readPageNumber(request.query.page)
    if (page === null) {
      return redirectTo(h, address)
    }

    const { body: dataAsset } = await readManagedDataAsset(request, {
      identifier
    })
    assertCanManage(request, dataAsset)

    const { body } = await request.catalogueApi.get(
      dataAssetPath(identifier, 'changes'),
      {
        query: { 'page[number]': page },
        schema: dataAssetChangeListDocument
      }
    )
    if (isPastLastPage(page, body.meta.page.totalPages)) {
      return redirectTo(h, address)
    }

    return h.view(
      'manage/history/history',
      buildHistoryView({
        identifier,
        title: dataAsset.data.attributes.titleName,
        body,
        page
      })
    )
  }
}
