import Boom from '@hapi/boom'

import { relatedResources } from '#/server/common/helpers/catalogue-api/json-api.js'
import { logSecurityEvent } from '#/server/common/helpers/logging/security-event.js'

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
