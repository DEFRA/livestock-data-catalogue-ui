import {
  buildCatalogueDataAssetPage,
  readDataAssetDocument
} from '../../data-assets/data-asset-page.js'
import { manageAddress, manageDataAssetAddress } from '../manage-paths.js'
import { assertCanManage, dataAssetOptions } from '../manage-route.js'

export const previewController = {
  method: 'GET',
  path: `${manageAddress}/{identifier}/preview`,
  options: dataAssetOptions(),
  async handler(request, h) {
    const client = request.catalogueApi
    const { identifier } = request.params

    const document = await readDataAssetDocument(client, identifier)
    assertCanManage(request, document)
    const page = await buildCatalogueDataAssetPage(client, document)

    return h.view('data-assets/data-asset', {
      ...page,
      manageHref: null,
      pageTitle: `Preview: ${page.title}`,
      preview: { returnHref: manageDataAssetAddress(identifier) }
    })
  }
}
