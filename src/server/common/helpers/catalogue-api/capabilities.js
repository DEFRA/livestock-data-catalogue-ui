import Boom from '@hapi/boom'

import { config } from '#/config/config.js'
import { logSecurityEvent } from '#/server/common/helpers/logging/security-event.js'
import { statusCodes } from '#/server/common/constants/status-codes.js'
import { CatalogueApiError } from './errors.js'
import { signedInUserDocument } from './response-schemas.js'

/**
 * What the signed-in user may see and do, from the backend's GET /v1/me (UD4),
 * kept in their server-side session for USER_PERMISSIONS_CACHE_SECONDS. It is
 * for showing the right links. The UI decides no permission (UD2): the API
 * checks every request again.
 */

const sessionKey = 'userCapabilities'
const millisecondsInSecond = 1000

export const catalogueRoles = Object.freeze({
  user: 'CatalogueUser',
  dataSteward: 'DataSteward',
  administrator: 'Administrator'
})
const knownRoles = new Set(Object.values(catalogueRoles))

/**
 * What a user's roles let the UI show. The reserved `DataOwner` role and any
 * role the UI doesn't know give nothing. Someone with both the `DataSteward`
 * and `Administrator` roles gets both sets.
 * @param {string[]} [roles]
 * @param {string|null} [personId] - the user's registered person, if they are one
 */
export function describeCapabilities(roles = [], personId = null) {
  const known = roles.filter((role) => knownRoles.has(role))
  const isDataSteward = known.includes(catalogueRoles.dataSteward)
  const isAdministrator = known.includes(catalogueRoles.administrator)

  return {
    roles: known,
    personId,
    canManageDataAssets: isDataSteward || isAdministrator,
    canCreateDataAssets: isDataSteward,
    canAdministerCatalogue: isAdministrator
  }
}

/**
 * Reads the answer kept in the session, if it is for this user and fresh.
 */
function readCached(request, userId) {
  const cached = request.yar.get(sessionKey)
  const isUsable =
    typeof userId === 'string' &&
    cached?.userId === userId &&
    Array.isArray(cached.roles) &&
    cached.expiresAt > Date.now()

  return isUsable ? cached : null
}

function keep(request, userId, { roles, personId }) {
  // With no user ID there is nobody to tie the answer to, so nothing is kept
  if (typeof userId !== 'string') {
    return
  }

  request.yar.set(sessionKey, {
    userId,
    roles,
    personId,
    expiresAt:
      Date.now() +
      config.get('userPermissions.cacheSeconds') * millisecondsInSecond
  })
}

async function readFromBackend(request) {
  try {
    const { body } = await request.catalogueApi.get('/v1/me', {
      schema: signedInUserDocument
    })
    return body.data
  } catch (error) {
    if (
      error instanceof CatalogueApiError &&
      error.status === statusCodes.forbidden
    ) {
      // Assignment in Microsoft Entra ID should prevent this
      logSecurityEvent(
        request,
        'catalogue-user-has-no-role',
        'The catalogue API says the signed-in user has no catalogue role. Check their assignment in Microsoft Entra ID'
      )
      throw Boom.forbidden()
    }
    throw error
  }
}

/**
 * The signed-in user's capabilities: from their session if the answer is
 * fresh, otherwise from GET /v1/me.
 * @param {import('@hapi/hapi').Request} request - a signed-in request
 */
export async function loadUserCapabilities(request) {
  const userId = request.auth.credentials?.id
  const cached = readCached(request, userId)
  if (cached) {
    return describeCapabilities(cached.roles, cached.personId)
  }

  const user = await readFromBackend(request)
  const capabilities = describeCapabilities(
    user.attributes.roles,
    user.relationships.person.data?.id ?? null
  )
  keep(request, userId, capabilities)
  return capabilities
}
