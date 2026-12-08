import Boom from '@hapi/boom'
import Joi from 'joi'

import { logSecurityEvent } from '#/server/common/helpers/logging/security-event.js'

/**
 * What every administration route shares (UI-PAGES.md section 6): who may use
 * it, and how its address and form are accepted.
 */

const formContentType = 'application/x-www-form-urlencoded'
// A form here holds a few short answers. The API's own limit is 64 KB
const maxFormKilobytes = 16
const bytesInKilobyte = 1024
const maxFormBytes = maxFormKilobytes * bytesInKilobyte

/**
 * Only catalogue administrators may use the administration pages. Everyone
 * else, a data steward or catalogue user included, sees "Page not found" for
 * GET and POST, so nothing says the page exists (UI-PAGES.md section 2). This
 * runs before anything in the request is checked, so a form never says more
 * to someone who may not use the page. The API refuses them anyway (UD2): this
 * only keeps the UI from showing a page it would have to fail on.
 */
export const requireAdministrator = {
  method(request, h) {
    if (request.app.userCapabilities?.canAdministerCatalogue === true) {
      return h.continue
    }

    logSecurityEvent(
      request,
      'admin-page-refused',
      'A user who is not a catalogue administrator asked for an administration page'
    )
    throw Boom.notFound()
  }
}

/**
 * A form that has fields the page doesn't have, a field twice, or a field in
 * the wrong shape, can only come from a changed form or an old copy of the
 * page. The user sees the problem page with status 400, nothing is sent to the
 * API, and it is logged as a security event (UI-PAGES.md section 1). The
 * answers are never logged. An address that isn't one of the page's is "Page
 * not found".
 */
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

/**
 * The options of a route that only administrators may use.
 * @param {object} [checks]
 * @param {Record<string, import('joi').Schema>} [checks.params] - the
 * address's parameters, such as an ID
 * @param {import('joi').Schema} [checks.query] - the address's query
 * @param {Record<string, import('joi').Schema>} [checks.form] - for a POST:
 * every field the page has, such as `{ name: Joi.string().allow('') }`. Only
 * form data of a bounded size is read, and the CSRF token is checked and
 * removed before this
 * @returns {object}
 */
export function adminOptions({ params, query, form } = {}) {
  return {
    ext: { onPostAuth: requireAdministrator },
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
