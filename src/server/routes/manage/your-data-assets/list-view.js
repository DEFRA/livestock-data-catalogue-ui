import { relatedId } from '#/server/common/helpers/catalogue-api/json-api.js'
import { formatCalendarDate } from '#/server/common/helpers/format-values.js'
import {
  listPageTitle,
  listPagination
} from '#/server/common/helpers/forms/list-pages.js'
import {
  createAddress,
  manageAddress,
  manageDataAssetAddress
} from '../manage-paths.js'
import { publicationStateTag } from '#/server/common/helpers/data-assets/publication-state-tag.js'

const notProvided = 'Not provided'
const notSet = 'Not set'

export function buildListView({ body, stateNames, page, canCreate }) {
  const { totalPages } = body.meta.page

  return {
    pageTitle: listPageTitle('Your data assets', page, totalPages),
    createHref: canCreate ? createAddress : null,
    rows: body.data.map((dataAsset) => ({
      href: manageDataAssetAddress(dataAsset.id),
      title: dataAsset.attributes.titleName,
      identifier: dataAsset.id,
      stateTag: publicationStateTag(
        relatedId(dataAsset, 'publicationState'),
        stateNames
      ),
      lastChanged:
        formatCalendarDate(dataAsset.attributes.metadataDate) ?? notProvided,
      nextReview:
        formatCalendarDate(dataAsset.attributes.nextReviewDate) ?? notSet
    })),
    pagination: listPagination(manageAddress, page, totalPages)
  }
}
