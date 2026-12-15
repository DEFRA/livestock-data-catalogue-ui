import Boom from '@hapi/boom'
import Joi from 'joi'

import { logSecurityEvent } from '#/server/common/helpers/logging/security-event.js'

const formContentType = 'application/x-www-form-urlencoded'
const maxFormKilobytes = 16
const bytesInKilobyte = 1024
const maxFormBytes = maxFormKilobytes * bytesInKilobyte

export const restrictedPlugin = 'restricted'

export const signInWithoutQueryPlugin = 'signInWithoutQuery'

export function capabilityNeededBy(request) {
  return request.route.settings.plugins?.[restrictedPlugin]?.capability
}

function refuseInvalidRequest(request, _h, error) {
  if (error.output?.payload?.validation?.source !== 'payload') {
    throw Boom.notFound()
  }

  logSecurityEvent(
    request,
    'form-refused',
    'A form was sent with fields the page does not have, or in the wrong shape'
  )
  throw Boom.badRequest()
}

export function restrictedRouteOptions(
  requirement,
  { params, query, form } = {}
) {
  return {
    ext: { onPostAuth: { method: requirement.method } },
    plugins: { [restrictedPlugin]: { capability: requirement.capability } },
    ...(form
      ? {
          payload: {
            parse: true,
            allow: formContentType,
            maxBytes: maxFormBytes
          }
        }
      : {}),
    validate: {
      ...(params ? { params: Joi.object(params) } : {}),
      ...(query ? { query } : {}),
      ...(form ? { payload: Joi.object(form).required() } : {}),
      failAction: refuseInvalidRequest
    }
  }
}
