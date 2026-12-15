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
