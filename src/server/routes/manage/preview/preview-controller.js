import {
  buildCatalogueDataAssetPage,
  readDataAssetDocument
} from '../../data-assets/data-asset-page.js'
import { manageAddress, manageDataAssetAddress } from '../manage-paths.js'
import { assertCanManage, dataAssetOptions } from '../manage-route.js'

/**
 * The preview (UI-PAGES.md section 5.12): the catalogue's page for a data
 * asset, as catalogue users would see it once it is published, for its
 * managers in every state. It is the catalogue page's own rendering, so it
 * can't differ: related data assets are filtered as there (only published and
 * deprecated ones, and `https` addresses), and the managers' answer is read
 * with the same includes, never the approver. A banner says it is a preview
 * and links back. It is "Page not found" for anyone who doesn't manage the data
 * asset.
 */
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
      // The banner links back to the overview, so there is no link to manage
      manageHref: null,
      pageTitle: `Preview: ${page.title}`,
      preview: { returnHref: manageDataAssetAddress(identifier) }
    })
  }
}
