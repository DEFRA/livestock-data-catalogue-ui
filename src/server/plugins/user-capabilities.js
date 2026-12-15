import { errorCode } from '#/server/common/helpers/auth/error-code.js'
import { loadUserCapabilities } from '#/server/common/helpers/catalogue-api/capabilities.js'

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
