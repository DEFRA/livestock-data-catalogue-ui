import { dataAssetListDocument } from '#/server/common/helpers/catalogue-api/response-schemas.js'
import { referenceNames } from '#/server/common/helpers/data-assets/names.js'
import { buildHomeView } from './home-view.js'

const recentlyUpdatedCount = 5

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
