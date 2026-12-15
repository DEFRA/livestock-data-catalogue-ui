import Boom from '@hapi/boom'

import { authPaths } from '#/server/common/constants/auth-paths.js'
import { statusCodes } from '#/server/common/constants/status-codes.js'
import { dropUserSession } from '#/server/common/helpers/auth/user-session.js'
import { maxReturnPathLength } from '#/server/common/helpers/auth/return-path.js'
import { logSecurityEvent } from '#/server/common/helpers/logging/security-event.js'
import { CatalogueApiError, errorKinds } from './errors.js'

const recentSignInMinutes = 5
const millisecondsInMinute = 60 * 1000
const recentSignInMs = recentSignInMinutes * millisecondsInMinute

function isRecentSignIn(signedInAt) {
  const signedInMs =
    typeof signedInAt === 'string' ? Date.parse(signedInAt) : Number.NaN
  const age = Date.now() - signedInMs
  return Number.isNaN(age) || age < recentSignInMs
}

function returnPathOf(request) {
  const withSearch =
    request.method === 'get' ? `${request.path}${request.url.search}` : null
  return withSearch && withSearch.length <= maxReturnPathLength
    ? withSearch
    : request.path
}

function describeRoute(request) {
  return `${request.method.toUpperCase()} ${request.route.path}`
}

async function signInAgain(request, h, error) {
  if (isRecentSignIn(request.auth.credentials?.signedInAt)) {
    request.logger.error(
      { err: error },
      `The catalogue API refused the access token on ${describeRoute(request)}, within 5 minutes of sign-in, so the user was not sent to sign in again`
    )
    Boom.boomify(error, { statusCode: statusCodes.serviceUnavailable })
    return h.continue
  }

  const sessionId = request.auth.artifacts?.sessionId
  request.sessionCookie.clear()
  if (sessionId) {
    await dropUserSession(request, sessionId)
  }
  request.logger.warn(
    `The catalogue API refused the access token on ${describeRoute(request)}, so the session was dropped and the user was sent to sign in again`
  )

  const next = encodeURIComponent(returnPathOf(request))
  return h
    .redirect(`${authPaths.signIn}?next=${next}`)
    .code(statusCodes.seeOther)
}

function refuse(request, h, error) {
  if (error.status === statusCodes.forbidden) {
    logSecurityEvent(
      request,
      'catalogue-api-forbidden',
      `The catalogue API refused the user on ${describeRoute(request)}`
    )
  }
  Boom.boomify(error, { statusCode: statusCodes.notFound })
  return h.continue
}

function problemFor(request, h, error, statusCode, level) {
  const details =
    error.problems.length > 0 ? ` (${error.problems.join(', ')})` : ''
  request.logger[level](
    { err: error },
    `The catalogue API call failed on ${describeRoute(request)} with code ${error.code}${details}`
  )
  Boom.boomify(error, { statusCode })
  return h.continue
}

export async function respondToCatalogueApiError(request, h) {
  const error = request.response
  if (!(error instanceof CatalogueApiError)) {
    return h.continue
  }

  switch (error.kind) {
    case errorKinds.signIn:
      return signInAgain(request, h, error)
    case errorKinds.notFound:
      return refuse(request, h, error)
    case errorKinds.tooManyRequests:
      return problemFor(request, h, error, statusCodes.tooManyRequests, 'warn')
    case errorKinds.unavailable:
      return problemFor(
        request,
        h,
        error,
        statusCodes.serviceUnavailable,
        'error'
      )
    case errorKinds.invalidResponse:
      return problemFor(request, h, error, statusCodes.badGateway, 'error')
    default:
      return problemFor(
        request,
        h,
        error,
        statusCodes.internalServerError,
        'error'
      )
  }
}
