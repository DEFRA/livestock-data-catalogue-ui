import Boom from '@hapi/boom'

import { relatedResources } from '#/server/common/helpers/catalogue-api/json-api.js'

/**
 * Finding the distribution that a page about one of them is for, in the data
 * asset the API sent (UI-PAGES.md section 5.7). A page for a distribution that
 * isn't there, because it was removed or was never this data asset's, doesn't
 * exist: "Page not found".
 */

/**
 * @param {{ data: object, included: Map<string, object>, params: object }} details
 * @returns {object} the distribution, as the API sent it
 */
export function findDistribution({ data, included, params }) {
  const distribution = relatedResources(data, 'distributions', included).find(
    ({ id }) => id === params.distributionId
  )
  if (!distribution) {
    throw Boom.notFound()
  }

  return distribution
}

/**
 * What the pages call a distribution: its name.
 * @param {object} distribution - as the API sent it
 * @returns {string}
 */
export function nameOf(distribution) {
  return distribution.attributes?.name ?? 'this distribution'
}
