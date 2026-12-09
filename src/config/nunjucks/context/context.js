import path from 'node:path'
import { readFileSync } from 'node:fs'

import { config } from '#/config/config.js'
import { buildNavigation } from './build-navigation.js'
import { buildSessionTimeout } from './build-session-timeout.js'
import { themeColour } from './theme-colour.js'
import { createLogger } from '#/server/common/helpers/logging/logger.js'

const logger = createLogger()
const assetPath = config.get('assetPath')
// The sharing image's address must be absolute
const assetUrl = new URL(assetPath, config.get('auth.externalBaseUrl')).href
const manifestPath = path.join(
  config.get('root'),
  '.public/.vite/manifest.json'
)

let viteManifest

export function context(request) {
  if (config.get('isProduction') && !viteManifest) {
    try {
      viteManifest = JSON.parse(readFileSync(manifestPath, 'utf-8'))
    } catch (error) {
      logger.error(`Vite ${path.basename(manifestPath)} not found`)
    }
  }

  return {
    // GOV.UK Frontend's template links the favicons, mobile home screen
    // icons, manifest and sharing image under these, using their file names
    assetPath,
    assetUrl,
    themeColor: themeColour,
    serviceDisplayName: config.get('serviceDisplayName'),
    breadcrumbs: [],
    navigation: buildNavigation(request),
    // For the timeout warning. The CSRF token is added to a page's own view by
    // the crumb plugin, but not to an error page made after it, so it is here
    // too: the warning's buttons are forms that need it
    sessionTimeout: buildSessionTimeout(request),
    crumb: request?.plugins?.crumb,
    getAssetPath(asset) {
      if (!config.get('isProduction')) {
        return `${assetPath}/${asset}`
      }

      const viteAssetPath = viteManifest?.[asset]?.file
      return `${assetPath}/${viteAssetPath ?? asset}`
    }
  }
}
