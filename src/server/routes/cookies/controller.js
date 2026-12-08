import { config } from '#/config/config.js'

export const cookiePolicyController = {
  method: 'GET',
  path: '/cookies',
  options: {
    // Open to everyone, but a signed-in user still sees the Sign out link
    auth: { mode: 'try' }
  },
  handler: function (_request, h) {
    return h.view('cookies/policy', {
      pageTitle: 'Cookies',
      sessionCookieName: config.get('auth.sessionCookieName'),
      sessionStoreCookieName: config.get('session.cache.name')
    })
  }
}

export const cookies = {
  plugin: {
    name: 'cookies',
    register(server) {
      server.route([cookiePolicyController])
    }
  }
}
