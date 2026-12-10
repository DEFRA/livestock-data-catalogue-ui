import { renewUserSession } from '#/server/common/helpers/auth/user-session.js'

/**
 * Starts the idle time of a signed-in user's session again after a request is
 * accepted: in `onPreHandler`, which runs after the CSRF token has been
 * checked (`onPostAuth`), the capability check (`onPostAuth`) and the
 * validation of the address and form, so a request that is refused never
 * keeps a session alive. See renewUserSession and ADR 0014.
 * @satisfies {import('@hapi/hapi').Plugin}
 */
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
