import Blankie from 'blankie'

import { config } from '#/config/config.js'
import { entraDiscoveryUri } from '#/server/common/helpers/auth/entra.js'

const entraLoginOrigin = new URL(entraDiscoveryUri(config.get('auth.tenantId')))
  .origin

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
