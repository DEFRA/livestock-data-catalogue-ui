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

/**
 * What Your data assets shows (UI-PAGES.md section 5.1): each data asset the
 * user manages, in any publication state, with its state's name, never its
 * code.
 */

const notProvided = 'Not provided'
const notSet = 'Not set'

/**
 * @param {object} options
 * @param {{ data: object[], meta: { page: { totalPages: number } } }} options.body
 * - one page of data assets, from `filter[managed]=true`
 * @param {Map<string, string>} options.stateNames - the publication states
 * @param {number} options.page
 * @param {boolean} options.canCreate - whether the user has the data steward
 * role
 */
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
