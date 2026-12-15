import Crumb from '@hapi/crumb'
import { config } from '#/config/config.js'
import { capabilityNeededBy } from '#/server/common/helpers/route-options.js'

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
      isSecure: config.get('isProduction'),
      isHttpOnly: true,
      isSameSite: 'Strict'
    }
  }
}
