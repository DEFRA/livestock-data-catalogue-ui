import { errorCode } from '#/server/common/helpers/auth/error-code.js'
import { loadUserCapabilities } from '#/server/common/helpers/catalogue-api/capabilities.js'

/**
 * Reads what the signed-in user may see (GET /v1/me, UD4) before the page is
 * drawn, so the navigation can show the links their roles allow. The answer is
 * kept in the user's server-side session for USER_PERMISSIONS_CACHE_SECONDS, so
 * most pages make no call. It is for showing links only: the API checks every
 * request again (UD2).
 *
 * The sign-in and sign-out routes and the assets don't need it, and signing out
 * must work even when the backend can't be reached.
 *
 * A route that is open to everyone but shows more to someone signed in (auth
 * mode `try`, such as the footer pages) must still open when the backend can't
 * be reached or refuses the user: its navigation then shows only the links
 * everyone may see and "Sign out", and nobody is sent to sign in, because the
 * page needs no sign-in.
 */

// Sign-in and sign-out routes, and the assets
const skippedPrefixes = ['/auth/', '/public/']

function isOpenToEveryone(request) {
  return request.route.settings.auth?.mode === 'try'
}

function needsCapabilities(request) {
  return (
    request.auth.isAuthenticated &&
    !skippedPrefixes.some((prefix) => request.path.startsWith(prefix))
  )
}

/**
 * @satisfies {import('@hapi/hapi').Plugin}
 */
export const userCapabilities = {
  plugin: {
    name: 'user-capabilities',
    dependencies: ['catalogue-api'],
    register(server) {
      server.ext('onPostAuth', async (request, h) => {
        if (!needsCapabilities(request)) {
          return h.continue
        }

        try {
          request.app.userCapabilities = await loadUserCapabilities(request)
        } catch (error) {
          if (!isOpenToEveryone(request)) {
            throw error
          }
          request.logger.warn(
            `The user's roles could not be read for the navigation (code: ${errorCode(error)}), so the page shows only the links everyone may see`
          )
        }
        return h.continue
      })
    }
  }
}
