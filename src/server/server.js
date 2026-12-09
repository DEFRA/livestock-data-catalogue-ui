import path from 'path'
import hapi from '@hapi/hapi'
import Scooter from '@hapi/scooter'

import { router } from './plugins/router.js'
import { config } from '#/config/config.js'
import { pulse } from './plugins/pulse.js'
import { errorPages } from './plugins/error-pages.js'
import { securityHeaders } from './plugins/security-headers.js'
import { nunjucksConfig } from '#/config/nunjucks/nunjucks.js'
import { requestTracing } from './plugins/request-tracing.js'
import { requestLogger } from './plugins/request-logger.js'
import { sessionCache } from './plugins/session-cache.js'
import { getCacheEngine } from './common/helpers/session-cache/cache-engine.js'
import { secureContext } from '@defra/hapi-secure-context'
import { contentSecurityPolicy } from './plugins/content-security-policy.js'
import { metrics } from '@defra/cdp-metrics'
import { cacheControl } from '#/server/plugins/cache-control.js'
import { csrf } from '#/server/plugins/csrf.js'
import { authOidc } from '#/server/plugins/auth-oidc.js'
import { authSession } from '#/server/plugins/auth-session.js'
import { sessionRenewal } from '#/server/plugins/session-renewal.js'
import { catalogueApi } from '#/server/plugins/catalogue-api.js'
import { userCapabilities } from '#/server/plugins/user-capabilities.js'

export async function createServer() {
  const server = hapi.server({
    host: config.get('host'),
    port: config.get('port'),
    routes: {
      validate: {
        options: {
          abortEarly: false
        }
      },
      files: {
        relativeTo: path.resolve(config.get('root'), '.public')
      },
      security: {
        hsts: {
          maxAge: 31536000,
          includeSubDomains: true,
          preload: false
        },
        xss: false,
        noSniff: true,
        xframe: true,
        referrer: 'no-referrer'
      }
    },
    router: {
      stripTrailingSlash: true
    },
    cache: [
      {
        name: config.get('session.cache.name'),
        engine: getCacheEngine(config.get('session.cache.engine'))
      }
    ],
    state: {
      strictHeader: false
    }
  })
  await server.register([
    requestLogger,
    requestTracing,
    metrics,
    secureContext,
    pulse,
    contentSecurityPolicy,
    sessionCache,
    authOidc,
    authSession, // Sets sign-in as the default for every route, so register before the router
    catalogueApi, // Before the error pages, which must see the page it chooses for an API error
    userCapabilities,
    sessionRenewal,
    nunjucksConfig,
    Scooter,
    csrf,
    router // Register all the controllers/routes defined in src/server/router.js
  ])

  // Error pages, before cache-control so error pages get no-store too
  await server.register(errorPages)
  await server.register(cacheControl)
  await server.register(securityHeaders)

  return server
}
