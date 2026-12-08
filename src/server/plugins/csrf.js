// CSRF protection using @hapi/crumb.
//
// Crumb generates a unique token per request and validates it on POST
// submissions. This prevents cross-site request forgery attacks where
// a malicious site could trick a user's browser into submitting a form
// on the user's behalf.
//
// HOW IT WORKS:
// 1. Crumb sets an httpOnly cookie containing the CSRF token
// 2. The token is made available in templates as {{ crumb }}
// 3. Forms include it as a hidden input: <input name="crumb" value="{{ crumb }}">
// 4. On POST, Crumb checks the submitted token matches the cookie
// 5. If they don't match, the request is rejected with 403 Forbidden

import Crumb from '@hapi/crumb'
import { config } from '#/config/config.js'
import { capabilityNeededBy } from '#/server/common/helpers/route-options.js'

/**
 * Someone who may not use a restricted page sees "Page not found" for it, for
 * GET and POST (UI-PAGES.md section 2), so the token isn't asked of them
 * first: a missing token would be a 403 that says the page exists. They never
 * reach a handler (the route's own check ends the request), so there is
 * nothing for a forged request to change.
 *
 * It fails closed. Only a route that its options mark as restricted
 * (`restrictedRouteOptions`), and that names the capability it needs, can skip
 * the check, and only for a user who lacks that capability. Every other route,
 * whatever its address, asks for the token. The user's capabilities are read
 * before this, by the user-capabilities plugin.
 * @param {import('@hapi/hapi').Request} request
 */
function skipsToken(request) {
  const capability = capabilityNeededBy(request)

  return (
    typeof capability === 'string' &&
    request.app.userCapabilities?.[capability] !== true
  )
}

export const csrf = {
  plugin: Crumb,
  options: {
    skip: skipsToken,
    cookieOptions: {
      // Only set Secure flag in production (HTTPS).
      // In development (HTTP), Secure cookies won't be sent.
      isSecure: config.get('isProduction'),
      // The token reaches forms from the server-rendered page (the hidden
      // `crumb` field), never from JavaScript, so scripts don't need to read
      // the cookie, and it is only sent on requests from this site. hapi
      // defaults to both, but they are set here so a change of default can't
      // weaken them.
      isHttpOnly: true,
      isSameSite: 'Strict'
    }
  }
}
