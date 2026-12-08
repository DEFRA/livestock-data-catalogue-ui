import { config } from '#/config/config.js'
import { formatDuration } from '#/server/common/helpers/format-duration.js'

// Cookies that other plugins name themselves, and that have no setting here
const signInStateCookieName = 'hapi-auth-oidc'
const crumbCookieName = 'crumb'
const textBreak = 'govuk-!-text-break-word'
// A table keeps each column as wide as its longest word, so a cell may break a
// word anywhere to fit a 320 px screen (WCAG 1.4.10, see components/_break-anywhere.scss)
const breakAnywhere = 'app-break-anywhere'
const millisecondsInSecond = 1000

/**
 * Builds the rows of the cookies table, one for each cookie the service sets.
 * The names and times come from the settings the cookies are set with, so the
 * page can't go out of date when a setting changes. The cookies page's test
 * checks every row against the cookies the server has registered.
 * @returns {Array<Array<{ text: string, classes?: string }>>}
 */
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
    // Open to everyone, but a signed-in user still sees the Sign out link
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
