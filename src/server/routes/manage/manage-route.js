import Boom from '@hapi/boom'

import { dataAssetIdentifierSchema } from '#/server/common/helpers/catalogue-api/path-patterns.js'
import { logSecurityEvent } from '#/server/common/helpers/logging/security-event.js'
import { restrictedRouteOptions } from '#/server/common/helpers/route-options.js'

function refuse(request, message) {
  logSecurityEvent(request, 'manage-page-refused', message)
  throw Boom.notFound()
}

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

export function managerOptions(checks) {
  return restrictedRouteOptions(requireManager, checks)
}

export function dataAssetOptions({ params = {}, ...checks } = {}) {
  return managerOptions({
    ...checks,
    params: { identifier: dataAssetIdentifierSchema, ...params }
  })
}

export function assignRolesOptions({ params = {}, ...checks } = {}) {
  return restrictedRouteOptions(requireAdministrator, {
    ...checks,
    params: { identifier: dataAssetIdentifierSchema, ...params }
  })
}

export function createOptions(checks) {
  return restrictedRouteOptions(requireDataSteward, checks)
}

export function assertCanManage(request, { data }) {
  if (data.meta?.permissions?.canManage !== true) {
    refuse(
      request,
      'A user asked for a manage page of a data asset they do not manage'
    )
  }
}

export function assertCanAssignRoles(request, { data }) {
  if (data.meta?.permissions?.canAssignRoles !== true) {
    refuse(
      request,
      'A user asked for a page that changes who is responsible for a data asset they may not change it for'
    )
  }
}
