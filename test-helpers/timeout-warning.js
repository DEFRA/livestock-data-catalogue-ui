import path from 'node:path'
import nunjucks from 'nunjucks'

import { config } from '#/config/config.js'
import { buildSessionTimeout } from '#/config/nunjucks/context/build-session-timeout.js'

const root = config.get('root')
const environment = nunjucks.configure(
  [
    path.join(root, 'node_modules/govuk-frontend/dist/'),
    path.join(root, 'src/server/common/templates')
  ],
  { autoescape: true, trimBlocks: true, lstripBlocks: true }
)

/**
 * The timeout warning's markup, as the layout includes it for a signed-in
 * user, so the browser script's tests use the markup the server sends.
 * @param {{ crumb?: string, sessionTimeout?: object }} [options] - a
 * different time, or no crumb, for a test that needs one
 * @returns {string} the <dialog>, or nothing for someone not signed in
 */
export function renderTimeoutWarning({
  crumb = 'fake-crumb-token',
  sessionTimeout = buildSessionTimeout({ auth: { isAuthenticated: true } })
} = {}) {
  return environment.render('partials/app-timeout-warning.njk', {
    crumb,
    sessionTimeout
  })
}
