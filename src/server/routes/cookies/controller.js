import { config } from '#/config/config.js'
import { formatDuration } from '#/server/common/helpers/format-duration.js'

const signInStateCookieName = 'hapi-auth-oidc'
const crumbCookieName = 'crumb'
const textBreak = 'govuk-!-text-break-word'
const breakAnywhere = 'app-break-anywhere'
const millisecondsInSecond = 1000

function buildCookieRows() {
  const sessionTime = formatDuration(config.get('session.cookie.ttl'))
  const absoluteTime = formatDuration(config.get('session.absoluteTtl'))
  const signInStateTime = formatDuration(config.get('auth.stateTtl'))
  const permissionsTime = formatDuration(
    config.get('userPermissions.cacheSeconds') * millisecondsInSecond
  )

  return [
    [
      config.get('auth.sessionCookieName'),
      'Keeps you signed in to the service',
      `${sessionTime} after you last use the service, or ${absoluteTime} after you sign in, whichever comes first`
    ],
    [
      config.get('session.cache.name'),
      `Holds a random reference to a record on our servers, which remembers the page you asked for while you sign in (we delete it after ${signInStateTime}, or when you have signed in) and which links your role lets you see (we check again after ${permissionsTime})`,
      sessionTime
    ],
    [
      signInStateCookieName,
      'Checks that your sign-in request came from this service',
      `${signInStateTime}, or when you have signed in`
    ],
    [
      crumbCookieName,
      'Protects forms from cross-site request forgery',
      'When you close your browser'
    ]
  ].map(([name, purpose, expires]) => [
    { text: name, classes: `${textBreak} ${breakAnywhere}` },
    { text: purpose, classes: breakAnywhere },
    { text: expires, classes: breakAnywhere }
  ])
}

export const cookiePolicyController = {
  method: 'GET',
  path: '/cookies',
  options: {
    auth: { mode: 'try' }
  },
  handler(_request, h) {
    return h.view('cookies/policy', {
      pageTitle: 'Cookies',
      cookieRows: buildCookieRows()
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
