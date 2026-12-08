import Boom from '@hapi/boom'

import { relatedResources } from '#/server/common/helpers/catalogue-api/json-api.js'
import { logSecurityEvent } from '#/server/common/helpers/logging/security-event.js'

/**
 * Finding the record that a page about one of a data asset's records is for
 * (a distribution, a related resource), in the data asset the API sent
 * (UI-PAGES.md sections 5.7 and 5.9). A page for a record that isn't there,
 * because it was removed or was never this data asset's, doesn't exist: "Page
 * not found", and a request for another data asset's record is logged as a
 * security event, as any other manage page refused. The event holds no ID or
 * name.
 */

/**
 * @param {{ data: object, included: Map<string, object>, params: object, request: import('@hapi/hapi').Request }} details
 * @param {object} record
 * @param {string} record.member - the data asset's relationship that holds
 * the records, such as `distributions`
 * @param {string} record.parameter - the address parameter that holds the
 * record's ID, such as `distributionId`
 * @param {string} record.what - what the record is, for the security event,
 * such as "a distribution"
 * @returns {object} the record, as the API sent it
 */
export function findRecordInDataAsset(
  { data, included, params, request },
  { member, parameter, what }
) {
  const record = relatedResources(data, member, included).find(
    ({ id }) => id === params[parameter]
  )
  if (!record) {
    logSecurityEvent(
      request,
      'manage-page-refused',
      `A user asked for a page about ${what} that is not in the data asset`
    )
    throw Boom.notFound()
  }

  return record
}
