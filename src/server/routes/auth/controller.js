import { randomUUID } from 'node:crypto'
import Boom from '@hapi/boom'
import Joi from 'joi'

import { config } from '#/config/config.js'
import { authPaths } from '#/server/common/constants/auth-paths.js'
import { statusCodes } from '#/server/common/constants/status-codes.js'
import { entraDiscoveryUri } from '#/server/common/helpers/auth/entra.js'
import {
  maxReturnPathLength,
  safeReturnPath
} from '#/server/common/helpers/auth/return-path.js'
import {
  keepReturnPath,
  takeReturnPath
} from '#/server/common/helpers/auth/sign-in-state.js'
import { signOutRedirectUrl } from '#/server/common/helpers/auth/sign-out-redirect.js'
import { timedOutPage } from '#/server/common/helpers/auth/timed-out-page.js'
import {
  createUserSession,
  dropUserSession,
  renewal,
  renewUserSession
} from '#/server/common/helpers/auth/user-session.js'
import {
  absoluteTimeLeftMs,
  sessionCacheTtlMs
} from '#/server/common/helpers/auth/session-limits.js'

const authConfig = config.get('auth')
// The sign-out form has only the CSRF token
const maxSignOutBytes = 1024

// Entra ID sends back a few short parameters: code, state and session_state,
// or error details. Allow only that shape, so nothing large or nested reaches
// the token exchange. The state and PKCE checks protect the rest.
const maxCallbackBytes = 16 * 1024
const callbackParameters = Joi.object()
  .pattern(/^[a-z_]{1,64}$/, Joi.string().max(4096))
  .max(10)

function rejectCallback(request) {
  request.logger.warn('Sign-in response rejected: unexpected parameters')
  throw Boom.unauthorized()
}

async function completeSignIn(request, h) {
  // Throws a 401 if the response fails the state, PKCE or token checks
  const credentials = await request.callback(h)
  if (!credentials?.claims?.oid) {
    request.logger.warn('Sign-in response had no user identifier')
    throw Boom.unauthorized()
  }

  const sessionId = randomUUID()
  const userSession = createUserSession(credentials)
  await request.server.userSessionCache.set(
    sessionId,
    userSession,
    sessionCacheTtlMs(absoluteTimeLeftMs(userSession.signedInAt))
  )
  request.sessionCookie.set({ sessionId })
  request.logger.info('User signed in')

  // Entra ID posts the sign-in response from its own site (form_post), so the
  // browser sends none of this service's SameSite=Lax cookies with it, and the
  // session store (yar) holding the return path can't be read here. A 303
  // turns it into a GET navigation to this service, which does carry them.
  return h.redirect(authPaths.signedIn).code(statusCodes.seeOther)
}

export const signInController = {
  // 'try', not false: a signed-in user is sent straight on, so a link from
  // another site can't end their session by starting a new sign-in
  options: {
    auth: { mode: 'try' },
    validate: {
      query: Joi.object({
        next: Joi.string().max(maxReturnPathLength)
      })
    }
  },
  async handler(request, h) {
    const returnPath = safeReturnPath(request.query.next)
    if (request.auth.isAuthenticated) {
      return h.redirect(returnPath)
    }

    // A cookie for a session that no longer works has already been cleared by
    // the session strategy (clearInvalid); any server copy has been dropped
    // by validation or expires after its TTL
    await keepReturnPath(request, returnPath)
    return request.login(h)
  }
}

export const callbackQueryController = {
  options: {
    auth: false,
    validate: {
      query: callbackParameters,
      failAction: rejectCallback
    }
  },
  handler: completeSignIn
}

export const callbackFormPostController = {
  options: {
    auth: false,
    // Entra ID can't send a CSRF token; the state and PKCE checks do that job
    plugins: { crumb: false },
    payload: {
      parse: true,
      allow: 'application/x-www-form-urlencoded',
      maxBytes: maxCallbackBytes
    },
    validate: {
      // Entra ID's form post has no query string, and the library would
      // otherwise read one alongside the checked body
      query: Joi.object({}),
      payload: callbackParameters,
      failAction: rejectCallback
    }
  },
  handler: completeSignIn
}

export const signedInController = {
  // Needs sign-in (the server default): the session cookie set by the callback
  async handler(request, h) {
    const returnPath = safeReturnPath(await takeReturnPath(request))

    // Start a new session store after sign in, so a session ID set before it
    // (for example by an attacker) can't be carried into the signed-in session
    request.yar.reset()

    return h.redirect(returnPath)
  }
}

// Signing out changes state, so it is a POST with a CSRF token (the crumb plugin
// checks it) and a GET only shows the page that has the button. Another site
// can't sign a user out with a link or an image.
export const signOutPageController = {
  // 'try', not false: someone whose session has already ended can still open
  // the page and sign out of Entra ID, and nobody is sent to sign in just so
  // they can sign out
  options: {
    auth: { mode: 'try' }
  },
  handler(_request, h) {
    return h.view('auth/sign-out', {
      pageTitle: 'Sign out',
      signOutPath: authPaths.signOut
    })
  }
}

export const signOutController = {
  options: {
    auth: { mode: 'try' },
    payload: {
      parse: true,
      allow: 'application/x-www-form-urlencoded',
      maxBytes: maxSignOutBytes
    },
    validate: {
      // The crumb plugin removes the CSRF token once it has checked it, so
      // the form has no other field
      payload: Joi.object({})
    }
  },
  async handler(request, h) {
    const sessionId = request.auth.artifacts?.sessionId
    const loginHint = request.auth.isAuthenticated
      ? request.auth.credentials.loginHint
      : undefined

    // Clear the browser's state first, so the user is signed out here even
    // if the session store can't be reached
    request.sessionCookie.clear()
    request.yar.reset()
    if (sessionId) {
      await dropUserSession(request, sessionId)
    }
    request.logger.info('User signed out')

    const redirectUrl = await signOutRedirectUrl({
      discoveryUri: entraDiscoveryUri(authConfig.tenantId),
      externalBaseUrl: authConfig.externalBaseUrl,
      loginHint,
      logger: request.logger
    })
    // A 303 turns this POST into a GET of Entra ID's sign-out page
    return h.redirect(redirectUrl).code(statusCodes.seeOther)
  }
}

// What "Stay signed in" answers for each result of saving the session
const staySignedInStatus = {
  [renewal.renewed]: statusCodes.noContent,
  [renewal.skipped]: statusCodes.noContent,
  [renewal.recent]: statusCodes.noContent,
  [renewal.gone]: statusCodes.unauthorized,
  [renewal.failed]: statusCodes.serviceUnavailable
}

// "Stay signed in" in the timeout warning (WCAG 2.2.1). It changes state, so it
// is a POST with a CSRF token (the crumb plugin checks it), sent by the page's
// script. Every accepted request starts the idle time again (plugins/session-
// renewal.js), but at most once a minute, so this saves the session at once
// (never past the absolute limit), and the user can do it as often as they
// like until then.
export const staySignedInController = {
  // 'try', not the default: a session that has ended answers 401 with nothing in
  // it, which sends the page to the signed out page, not a redirect to sign in
  // that the page's script would follow and take for success
  options: {
    auth: { mode: 'try' },
    payload: {
      parse: true,
      allow: 'application/x-www-form-urlencoded',
      maxBytes: maxSignOutBytes
    },
    validate: {
      // The crumb plugin removes the CSRF token once it has checked it
      payload: Joi.object({})
    }
  },
  async handler(request, h) {
    if (!request.auth.isAuthenticated) {
      return h.response().code(statusCodes.unauthorized)
    }

    // "Stay signed in" is the user's own choice, so it saves the session now,
    // whatever the accepted request before it did. If it can't, the page is
    // told, so it doesn't say the user stayed signed in when they didn't
    const result = await renewUserSession(request, { force: true })

    return h.response().code(staySignedInStatus[result])
  }
}

export const signedOutController = {
  options: {
    auth: false
  },
  handler(_request, h) {
    return h.view('auth/signed-out', {
      pageTitle: 'You have signed out',
      signInPath: authPaths.signIn
    })
  }
}

// Where a user lands when their session has ended without them signing out,
// because they were idle for too long or reached the absolute limit
export const timedOutController = {
  options: {
    auth: false
  },
  handler(_request, h) {
    return timedOutPage(h)
  }
}
