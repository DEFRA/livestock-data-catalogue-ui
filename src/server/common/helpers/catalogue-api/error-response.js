import Boom from '@hapi/boom'

import { authPaths } from '#/server/common/constants/auth-paths.js'
import { statusCodes } from '#/server/common/constants/status-codes.js'
import { dropUserSession } from '#/server/common/helpers/auth/user-session.js'
import { maxReturnPathLength } from '#/server/common/helpers/auth/return-path.js'
import { logSecurityEvent } from '#/server/common/helpers/logging/security-event.js'
import { CatalogueApiError, errorKinds } from './errors.js'

/**
 * Turns an error from the catalogue API that no page handled into the page the
 * user should see (UD7, UI-PAGES.md section 3.1). A page handles the errors it
 * expects, such as a field error or a refusal, by catching the
 * CatalogueApiError; everything else ends up here.
 *
 * The error is given the status of the page the user should see, in place, and
 * the error pages plugin then draws it. Returning a new error from here would
 * end the chain of extensions, and the error pages would never see it.
 */

const recentSignInMinutes = 5
const millisecondsInMinute = 60 * 1000
const recentSignInMs = recentSignInMinutes * millisecondsInMinute

/**
 * A token the API refuses straight after sign-in will be refused again, so
 * sending the user to sign in again would loop. A sign-in time that can't be
 * read counts as recent, so this fails closed.
 */
function isRecentSignIn(signedInAt) {
  const signedInMs =
    typeof signedInAt === 'string' ? Date.parse(signedInAt) : Number.NaN
  const age = Date.now() - signedInMs
  return Number.isNaN(age) || age < recentSignInMs
}

// A GET returns to the page the user asked for, search words included. After a
// POST, the page's own address: the page's GET address is the same path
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
  // Nothing says the page exists, but a 403 may be someone probing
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
  // The same error, so the error pages log its code
  Boom.boomify(error, { statusCode })
  return h.continue
}

/**
 * onPreResponse for the catalogue API's errors. Register it before the error
 * pages plugin, so the page it chooses is the one that gets drawn.
 * @param {import('@hapi/hapi').Request} request
 * @param {import('@hapi/hapi').ResponseToolkit} h
 */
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
      // A field error, refusal, check or revision a page didn't handle, a code
      // the UI never causes, or a call with no token: a defect in the UI
      return problemFor(
        request,
        h,
        error,
        statusCodes.internalServerError,
        'error'
      )
  }
}
