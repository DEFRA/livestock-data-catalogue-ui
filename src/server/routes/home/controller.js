import { dataAssetListDocument } from '#/server/common/helpers/catalogue-api/response-schemas.js'
import { referenceNames } from '#/server/common/helpers/data-assets/names.js'
import { buildHomeView } from './home-view.js'

const recentlyUpdatedCount = 5

/**
 * The home page (UI-PAGES.md section 4.1): a search form, the catalogue by
 * domain and owning organisation, and the 5 most recently updated data assets.
 * The API's catalogue view counts and lists published and deprecated data
 * assets only. The calls don't depend on each other, so they run together.
 */
export const homeController = {
  async handler(request, h) {
    const client = request.catalogueApi

    const [{ body }, typeNames] = await Promise.all([
      client.get('/v1/data-assets', {
        query: {
          sort: '-modificationDate',
          'page[size]': recentlyUpdatedCount
        },
        schema: dataAssetListDocument
      }),
      referenceNames(client, 'dataAssetTypes')
    ])

    return h.view('home/index', buildHomeView(body, typeNames))
  }
}
