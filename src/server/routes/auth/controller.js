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
const formContentType = 'application/x-www-form-urlencoded'
const maxSignOutBytes = 1024

const maxCallbackBytes = 16 * 1024
const callbackParameters = Joi.object()
  .pattern(/^[a-z_]{1,64}$/, Joi.string().max(4096))
  .max(10)

function rejectCallback(request) {
  request.logger.warn('Sign-in response rejected: unexpected parameters')
  throw Boom.unauthorized()
}

async function completeSignIn(request, h) {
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

  return h.redirect(authPaths.signedIn).code(statusCodes.seeOther)
}

export const signInController = {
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
    plugins: { crumb: false },
    payload: {
      parse: true,
      allow: formContentType,
      maxBytes: maxCallbackBytes
    },
    validate: {
      query: Joi.object({}),
      payload: callbackParameters,
      failAction: rejectCallback
    }
  },
  handler: completeSignIn
}

export const signedInController = {
  async handler(request, h) {
    const returnPath = safeReturnPath(await takeReturnPath(request))

    request.yar.reset()

    return h.redirect(returnPath)
  }
}

export const signOutPageController = {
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
      allow: formContentType,
      maxBytes: maxSignOutBytes
    },
    validate: {
      payload: Joi.object({})
    }
  },
  async handler(request, h) {
    const sessionId = request.auth.artifacts?.sessionId
    const loginHint = request.auth.isAuthenticated
      ? request.auth.credentials.loginHint
      : undefined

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
    return h.redirect(redirectUrl).code(statusCodes.seeOther)
  }
}

const staySignedInStatus = {
  [renewal.renewed]: statusCodes.noContent,
  [renewal.skipped]: statusCodes.noContent,
  [renewal.recent]: statusCodes.noContent,
  [renewal.gone]: statusCodes.unauthorized,
  [renewal.failed]: statusCodes.serviceUnavailable
}

export const staySignedInController = {
  options: {
    auth: { mode: 'try' },
    payload: {
      parse: true,
      allow: formContentType,
      maxBytes: maxSignOutBytes
    },
    validate: {
      payload: Joi.object({})
    }
  },
  async handler(request, h) {
    if (!request.auth.isAuthenticated) {
      return h.response().code(statusCodes.unauthorized)
    }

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

export const timedOutController = {
  options: {
    auth: false
  },
  handler(_request, h) {
    return timedOutPage(h)
  }
}
