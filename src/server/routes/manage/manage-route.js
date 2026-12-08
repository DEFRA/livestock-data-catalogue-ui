import Boom from '@hapi/boom'

import { dataAssetIdentifierSchema } from '#/server/common/helpers/catalogue-api/path-patterns.js'
import { logSecurityEvent } from '#/server/common/helpers/logging/security-event.js'
import { restrictedRouteOptions } from '#/server/common/helpers/route-options.js'

/**
 * Who may use the manage pages and how their addresses and forms are
 * accepted (UI-PAGES.md sections 2 and 5). Everyone else sees "Page not
 * found" for GET and POST, so nothing says a page exists. Hiding is for
 * usability only: the API checks every request and every data asset again
 * (UD2).
 */

function refuse(request, message) {
  logSecurityEvent(request, 'manage-page-refused', message)
  throw Boom.notFound()
}

/**
 * Data stewards and catalogue administrators may use the manage pages. A
 * catalogue user sees "Page not found". Which data assets a user manages is
 * for the API to say: a page reads the data asset and checks its
 * `meta.permissions` (see `assertCanManage`).
 */
export const requireManager = {
  capability: 'canManageDataAssets',
  method(request, h) {
    if (request.app.userCapabilities?.canManageDataAssets === true) {
      return h.continue
    }

    return refuse(
      request,
      'A user who is not a data steward or catalogue administrator asked for a manage page'
    )
  }
}

/**
 * Only data stewards may create a data asset, an administrator too when they
 * also have the role (UI-PAGES.md section 5.2). An administrator without it
 * sees "Page not found".
 */
export const requireDataSteward = {
  capability: 'canCreateDataAssets',
  method(request, h) {
    if (request.app.userCapabilities?.canCreateDataAssets === true) {
      return h.continue
    }

    return refuse(
      request,
      'A user who is not a data steward asked to create a data asset'
    )
  }
}

/**
 * Only catalogue administrators may say who is responsible for a data asset
 * (UI-PAGES.md section 5.6). A data steward sees "Page not found".
 */
export const requireAdministrator = {
  capability: 'canAdministerCatalogue',
  method(request, h) {
    if (request.app.userCapabilities?.canAdministerCatalogue === true) {
      return h.continue
    }

    return refuse(
      request,
      'A user who is not a catalogue administrator asked for a page that changes who is responsible'
    )
  }
}

/**
 * The options of a route for managers.
 * @param {Parameters<typeof restrictedRouteOptions>[1]} [checks] - the
 * address's `params` and `query`, and a POST's `form` fields
 * @returns {object}
 */
export function managerOptions(checks) {
  return restrictedRouteOptions(requireManager, checks)
}

/**
 * The options of a route about one data asset, whose identifier is checked
 * against its pattern before anything else.
 * @param {Parameters<typeof restrictedRouteOptions>[1]} [checks]
 * @returns {object}
 */
export function dataAssetOptions({ params = {}, ...checks } = {}) {
  return managerOptions({
    ...checks,
    params: { identifier: dataAssetIdentifierSchema, ...params }
  })
}

/**
 * The options of a route about one data asset that only a catalogue
 * administrator may use: who is responsible for it.
 * @param {Parameters<typeof restrictedRouteOptions>[1]} [checks]
 * @returns {object}
 */
export function assignRolesOptions({ params = {}, ...checks } = {}) {
  return restrictedRouteOptions(requireAdministrator, {
    ...checks,
    params: { identifier: dataAssetIdentifierSchema, ...params }
  })
}

/**
 * The options of the route to create a data asset.
 * @param {Parameters<typeof restrictedRouteOptions>[1]} [checks]
 * @returns {object}
 */
export function createOptions(checks) {
  return restrictedRouteOptions(requireDataSteward, checks)
}

/**
 * A manager's pages are for the data assets they manage: a published data
 * asset that anyone can read is "Page not found" to someone who doesn't manage
 * it (UI-PAGES.md section 5).
 * @param {import('@hapi/hapi').Request} request
 * @param {{ data: { meta?: { permissions?: { canManage?: boolean } } } }} document
 * - a data asset the API sent
 */
export function assertCanManage(request, { data }) {
  if (data.meta?.permissions?.canManage !== true) {
    refuse(
      request,
      'A user asked for a manage page of a data asset they do not manage'
    )
  }
}

/**
 * The pages that change who is responsible are for the data assets the user
 * may assign roles on, which the API says in `meta.permissions.canAssignRoles`
 * (a catalogue administrator, and not for a retired data asset).
 * @param {import('@hapi/hapi').Request} request
 * @param {{ data: { meta?: { permissions?: { canAssignRoles?: boolean } } } }} document
 * - a data asset the API sent
 */
export function assertCanAssignRoles(request, { data }) {
  if (data.meta?.permissions?.canAssignRoles !== true) {
    refuse(
      request,
      'A user asked for a page that changes who is responsible for a data asset they may not change it for'
    )
  }
}
