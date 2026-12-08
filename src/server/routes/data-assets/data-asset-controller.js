import Boom from '@hapi/boom'
import Joi from 'joi'

import {
  dataAssetIdentifierSchema,
  dataAssetPath
} from '#/server/common/helpers/catalogue-api/path-patterns.js'
import { dataAssetDocument } from '#/server/common/helpers/catalogue-api/response-schemas.js'
import { loadDataAssetLists } from './data-asset-lists.js'
import { buildDataAssetPage, isVisibleDataAsset } from './data-asset-view.js'

// Everything the page shows, in one call. Not `approvedBy`, which the API gives
// to managers only and which the page never shows or asks for
const include = [
  'organisation',
  'deliveryGroup',
  'informationAsset',
  'creator',
  'lastReviewedBy',
  'keywords',
  'distributions',
  'distributions.dataService',
  'governanceAssignments',
  'governanceAssignments.person',
  'custodians',
  'custodians.organisation',
  'dataAssetRelationships',
  'dataAssetRelationships.target'
].join(',')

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

    const { body } = await client.get(
      dataAssetPath(request.params.identifier),
      {
        query: { include },
        schema: dataAssetDocument
      }
    )
    // Nothing else is read for a data asset the user may not see
    if (!isVisibleDataAsset(body)) {
      return pageNotFound()
    }

    const lists = await loadDataAssetLists(client)
    const page = buildDataAssetPage(body, lists)

    return h.view('data-assets/data-asset', {
      ...page,
      pageTitle: page.title,
      breadcrumbs
    })
  }
}
