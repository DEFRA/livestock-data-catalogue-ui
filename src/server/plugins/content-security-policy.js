import Blankie from 'blankie'

import { config } from '#/config/config.js'
import { entraDiscoveryUri } from '#/server/common/helpers/auth/entra.js'

// Sign-out is a form POST that the service answers with a redirect to Entra
// ID's sign-out page. Browsers also check a form's redirects against
// `form-action`, so Entra ID's login origin, and nothing wider, is allowed.
// It comes from the same discovery address the sign-in uses.
const entraLoginOrigin = new URL(entraDiscoveryUri(config.get('auth.tenantId')))
  .origin

/**
 * Manage content security policies.
 * @satisfies {import('@hapi/hapi').Plugin}
 */
const contentSecurityPolicy = {
  plugin: Blankie,
  options: {
    defaultSrc: ['self'],
    baseUri: ['self'],
    connectSrc: ['self'],
    imgSrc: ['self', 'data:'],
    mediaSrc: ['self'],
    fontSrc: ['self', 'data:'],
    objectSrc: ['none'],
    scriptSrc: [
      'self',
      "'sha256-GUQ5ad8JK5KmEWmROf3LZd9ge94daqNvd8xy9YS1iDw='"
    ],
    styleSrc: ['self'],
    frameAncestors: ['none'],
    formAction: ['self', entraLoginOrigin],
    manifestSrc: ['self'],
    generateNonces: true
  }
}

export { contentSecurityPolicy }
