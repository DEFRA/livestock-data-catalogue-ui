import Boom from '@hapi/boom'

import { logSecurityEvent } from '#/server/common/helpers/logging/security-event.js'
import { restrictedRouteOptions } from '#/server/common/helpers/route-options.js'

/**
 * What every administration route shares (UI-PAGES.md section 6): who may use
 * it, and how its address and form are accepted.
 */

/**
 * Only catalogue administrators may use the administration pages. Everyone
 * else, a data steward or catalogue user included, sees "Page not found" for
 * GET and POST, so nothing says the page exists (UI-PAGES.md section 2). This
 * runs before anything in the request is checked, so a form never says more
 * to someone who may not use the page. The API refuses them anyway (UD2): this
 * only keeps the UI from showing a page it would have to fail on.
 */
export const requireAdministrator = {
  capability: 'canAdministerCatalogue',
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
 * The options of a route that only administrators may use.
 * @param {Parameters<typeof restrictedRouteOptions>[1]} [checks] - the
 * address's `params` and `query`, and a POST's `form` fields
 * @returns {object}
 */
export function adminOptions(checks) {
  return restrictedRouteOptions(requireAdministrator, checks)
}
