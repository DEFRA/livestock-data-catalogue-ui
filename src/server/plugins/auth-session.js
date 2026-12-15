import authCookie from '@hapi/cookie'

import { config } from '#/config/config.js'
import { authPaths } from '#/server/common/constants/auth-paths.js'
import { validateUserSession } from '#/server/common/helpers/auth/user-session.js'
import { signInWithoutQueryPlugin } from '#/server/common/helpers/route-options.js'

const sessionConfig = config.get('session')

export function signInAddressFor(request) {
  const keepsQuery =
    request.route.settings.plugins?.[signInWithoutQueryPlugin] === undefined
  const returnPath = keepsQuery
    ? request.url.pathname + request.url.search
    : request.url.pathname

  return `${authPaths.signIn}?next=${encodeURIComponent(returnPath)}`
}

function signInRedirect(request) {
  return request.method === 'post' ? undefined : signInAddressFor(request)
}

export const authSession = {
  plugin: {
    name: 'auth-session',
    dependencies: ['hapi-auth-oidc'],
    async register(server) {
      await server.register(authCookie)

      const userSessionCache = server.cache({
        cache: sessionConfig.cache.name,
        segment: 'user-session',
        expiresIn: sessionConfig.cache.ttl
      })
      server.decorate('server', 'userSessionCache', userSessionCache)

      const signInStateCache = server.cache({
        cache: sessionConfig.cache.name,
        segment: 'sign-in-state',
        expiresIn: config.get('auth.stateTtl')
      })
      server.decorate('server', 'signInStateCache', signInStateCache)

      server.auth.strategy('session', 'cookie', {
        cookie: {
          name: config.get('auth.sessionCookieName'),
          path: '/',
          password: sessionConfig.cookie.password,
          ttl: sessionConfig.cookie.ttl,
          isSecure: sessionConfig.cookie.secure,
          isHttpOnly: true,
          isSameSite: 'Lax',
          clearInvalid: true
        },
        keepAlive: true,
        redirectTo: signInRedirect,
        requestDecoratorName: 'sessionCookie',
        validate: validateUserSession
      })

      server.auth.default({ strategy: 'session', mode: 'required' })
    }
  }
}
