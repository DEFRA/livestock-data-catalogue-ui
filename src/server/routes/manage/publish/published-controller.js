import Boom from '@hapi/boom'

import { relatedId } from '#/server/common/helpers/catalogue-api/json-api.js'
import { dataAssetHref } from '#/server/common/helpers/data-assets/summaries.js'
import { publicationStates } from '#/server/common/helpers/data-assets/publication-state-tag.js'
import { feedbackContact } from '#/server/common/helpers/feedback-contact.js'
import { redirectTo } from '#/server/common/helpers/forms/list-pages.js'
import {
  createAddress,
  manageAddress,
  manageDataAssetAddress
} from '../manage-paths.js'
import { assertCanManage, dataAssetOptions } from '../manage-route.js'
import { readManagedDataAsset } from '../sections/read-managed-data-asset.js'
import { takePublished } from './publish-state.js'

export const publishedController = {
  method: 'GET',
  path: `${manageAddress}/{identifier}/published`,
  options: dataAssetOptions(),
  async handler(request, h) {
    const { identifier } = request.params
    const { body } = await readManagedDataAsset(request, { identifier })
    assertCanManage(request, body)

    if (!takePublished(request, identifier)) {
      return redirectTo(h, manageDataAssetAddress(identifier))
    }
    if (
      relatedId(body.data, 'publicationState') !== publicationStates.published
    ) {
      throw Boom.notFound()
    }

    const title = body.data.attributes.titleName
    const canCreate = request.app.userCapabilities?.canCreateDataAssets === true

    return h.view('manage/publish/published', {
      pageTitle: 'Data asset published',
      identifier: body.data.id,
      title,
      catalogueHref: dataAssetHref(identifier),
      yourDataAssetsHref: manageAddress,
      createHref: canCreate ? createAddress : null,
      feedbackHref: '/report-a-problem',
      ...feedbackContact('publishing a data asset')
    })
  }
}
