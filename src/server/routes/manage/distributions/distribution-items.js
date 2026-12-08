import Boom from '@hapi/boom'

import { relatedResources } from '#/server/common/helpers/catalogue-api/json-api.js'
import { logSecurityEvent } from '#/server/common/helpers/logging/security-event.js'

/**
 * Finding the distribution that a page about one of them is for, in the data
 * asset the API sent (UI-PAGES.md section 5.7). A page for a distribution that
 * isn't there, because it was removed or was never this data asset's, doesn't
 * exist: "Page not found", and a request for another data asset's distribution
 * is logged as a security event, as any other manage page refused.
 */

/**
 * @param {{ data: object, included: Map<string, object>, params: object, request: import('@hapi/hapi').Request }} details
 * @returns {object} the distribution, as the API sent it
 */
export function findDistribution({ data, included, params, request }) {
  const distribution = relatedResources(data, 'distributions', included).find(
    ({ id }) => id === params.distributionId
  )
  if (!distribution) {
    logSecurityEvent(
      request,
      'manage-page-refused',
      'A user asked for a page about a distribution that is not in the data asset'
    )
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
