import Boom from '@hapi/boom'

import { config } from '#/config/config.js'
import { logSecurityEvent } from '#/server/common/helpers/logging/security-event.js'
import { statusCodes } from '#/server/common/constants/status-codes.js'
import { CatalogueApiError } from './errors.js'
import { signedInUserDocument } from './response-schemas.js'

const sessionKey = 'userCapabilities'
const millisecondsInSecond = 1000
const deniedCacheSeconds = 60

export const catalogueRoles = Object.freeze({
  user: 'CatalogueUser',
  dataSteward: 'DataSteward',
  administrator: 'Administrator'
})
const knownRoles = new Set(Object.values(catalogueRoles))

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

function readCached(request, userId) {
  const cached = request.yar.get(sessionKey)
  const isUsable =
    typeof userId === 'string' &&
    cached?.userId === userId &&
    (cached.denied === true || Array.isArray(cached.roles)) &&
    cached.expiresAt > Date.now()

  return isUsable ? cached : null
}

function keep(request, userId, answer, seconds) {
  if (typeof userId !== 'string') {
    return
  }

  request.yar.set(sessionKey, {
    userId,
    ...answer,
    expiresAt: Date.now() + seconds * millisecondsInSecond
  })
}

async function readFromBackend(request, userId) {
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
      logSecurityEvent(
        request,
        'catalogue-user-has-no-role',
        'The catalogue API says the signed-in user has no catalogue role. Check their assignment in Microsoft Entra ID'
      )
      keep(request, userId, { denied: true }, deniedCacheSeconds)
      throw Boom.forbidden()
    }
    throw error
  }
}

export async function loadUserCapabilities(request) {
  const userId = request.auth.credentials?.id
  const cached = readCached(request, userId)
  if (cached?.denied) {
    throw Boom.forbidden()
  }
  if (cached) {
    return describeCapabilities(cached.roles, cached.personId)
  }

  const user = await readFromBackend(request, userId)
  const capabilities = describeCapabilities(
    user.attributes.roles,
    user.relationships.person.data?.id ?? null
  )
  keep(
    request,
    userId,
    { roles: capabilities.roles, personId: capabilities.personId },
    config.get('userPermissions.cacheSeconds')
  )
  return capabilities
}
