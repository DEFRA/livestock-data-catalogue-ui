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

/**
 * A data asset and its distributions (UI-PAGES.md section 4.3). Anything that
 * isn't a published or deprecated data asset the user may see is "Page not
 * found", nothing says it exists: an identifier that isn't one (with no API
 * call), an unknown one, one the API refuses, and a draft or retired one, even
 * for its managers, who use the preview.
 */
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
    // Nothing else is read for a data asset the user may not see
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
