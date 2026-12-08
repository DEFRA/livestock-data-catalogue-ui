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
 */

// Sign-in and sign-out routes, and the assets
const skippedPrefixes = ['/auth/', '/public/']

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
        if (needsCapabilities(request)) {
          request.app.userCapabilities = await loadUserCapabilities(request)
        }
        return h.continue
      })
    }
  }
}
