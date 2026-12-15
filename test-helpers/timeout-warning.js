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

export function renderTimeoutWarning({
  crumb = 'fake-crumb-token',
  sessionTimeout = buildSessionTimeout({ auth: { isAuthenticated: true } })
} = {}) {
  return environment.render('partials/app-timeout-warning.njk', {
    crumb,
    sessionTimeout
  })
}
