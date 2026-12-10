import authCookie from '@hapi/cookie'

import { config } from '#/config/config.js'
import { authPaths } from '#/server/common/constants/auth-paths.js'
import { validateUserSession } from '#/server/common/helpers/auth/user-session.js'
import { signInWithoutQueryPlugin } from '#/server/common/helpers/route-options.js'

const sessionConfig = config.get('session')

/**
 * The sign-in address for a user who isn't signed in, with the page they asked
 * for in `next`: its path and its query, unless the route says its query holds
 * what the user searched for (UI-PAGES.md section 5.9), when it is the path
 * only, so the words are not carried to the sign-in page and its state.
 * @param {import('@hapi/hapi').Request} request
 * @returns {string}
 */
export function signInAddressFor(request) {
  const keepsQuery =
    request.route.settings.plugins?.[signInWithoutQueryPlugin] === undefined
  const returnPath = keepsQuery
    ? request.url.pathname + request.url.search
    : request.url.pathname

  return `${authPaths.signIn}?next=${encodeURIComponent(returnPath)}`
}

/**
 * Where a user who isn't signed in goes to sign in, for a request that asks
 * for a page. A form posted after the session ended is not sent there: the
 * answer in it would be lost on the way, and the user wouldn't know. It gets
 * the "We did not save your answer" page instead (error-pages.js).
 * @param {import('@hapi/hapi').Request} request
 * @returns {string|undefined} no address for a POST, so the request fails
 */
function signInRedirect(request) {
  return request.method === 'post' ? undefined : signInAddressFor(request)
}

/**
 * Keeps staff signed in. The cookie holds only a random session ID; the user's
 * details and tokens stay on the server in the session cache, in their own
 * segment. Every route needs a signed-in user unless it opts out with
 * `auth: false` (or `auth: { mode: 'try' }`). Anyone not signed in is sent to
 * sign in, with the page they asked for kept in the `next` query parameter
 * (`signInAddressFor`), unless they posted a form, when they are told the
 * answer was not saved.
 */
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

      // The page the user asked for while they sign in. Anyone can create it
      // without an account, so it lives for minutes, not hours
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
        // The address is made here, rather than by the cookie scheme's
        // `appendNext`, which always keeps the query
        redirectTo: signInRedirect,
        requestDecoratorName: 'sessionCookie',
        validate: validateUserSession
      })

      server.auth.default({ strategy: 'session', mode: 'required' })
    }
  }
}
