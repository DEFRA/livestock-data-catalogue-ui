import Boom from '@hapi/boom'

import { logSecurityEvent } from '#/server/common/helpers/logging/security-event.js'
import { restrictedRouteOptions } from '#/server/common/helpers/route-options.js'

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

export function adminOptions(checks) {
  return restrictedRouteOptions(requireAdministrator, checks)
}
