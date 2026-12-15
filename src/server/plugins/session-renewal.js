import { renewUserSession } from '#/server/common/helpers/auth/user-session.js'

export const sessionRenewal = {
  plugin: {
    name: 'session-renewal',
    dependencies: ['auth-session'],
    register(server) {
      server.ext('onPreHandler', async (request, h) => {
        if (request.auth.isAuthenticated) {
          await renewUserSession(request)
        }

        return h.continue
      })
    }
  }
}
