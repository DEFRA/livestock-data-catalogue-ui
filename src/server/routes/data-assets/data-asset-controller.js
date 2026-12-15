import Boom from '@hapi/boom'
import Joi from 'joi'

import { dataAssetIdentifierSchema } from '#/server/common/helpers/catalogue-api/path-patterns.js'
import {
  buildCatalogueDataAssetPage,
  readDataAssetDocument
} from './data-asset-page.js'
import { isVisibleDataAsset } from './data-asset-view.js'

const breadcrumbs = [
  { text: 'Home', href: '/' },
  { text: 'Data assets', href: '/data-assets' }
]

function pageNotFound() {
  throw Boom.notFound()
}

export const dataAssetController = {
  method: 'GET',
  path: '/data-assets/{identifier}',
  options: {
    validate: {
      params: Joi.object({ identifier: dataAssetIdentifierSchema }),
      failAction: pageNotFound
    }
  },
  async handler(request, h) {
    const client = request.catalogueApi

    const document = await readDataAssetDocument(
      client,
      request.params.identifier
    )
    if (!isVisibleDataAsset(document)) {
      return pageNotFound()
    }

    const page = await buildCatalogueDataAssetPage(client, document)

    return h.view('data-assets/data-asset', {
      ...page,
      pageTitle: page.title,
      breadcrumbs
    })
  }
}
