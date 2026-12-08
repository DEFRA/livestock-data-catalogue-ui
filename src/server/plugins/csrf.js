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

export const csrf = {
  plugin: Crumb,
  options: {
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
