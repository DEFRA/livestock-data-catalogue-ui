import { deliveryGroupRoutes } from './delivery-groups/index.js'
import { landingController } from './landing-controller.js'
import { organisationRoutes } from './organisations/index.js'
import { peopleRoutes } from './people/index.js'
import { referenceListRoutes } from './reference-lists/index.js'

/**
 * Sets up the administration pages (UI-PAGES.md section 6), for catalogue
 * administrators only. These routes are registered in
 * src/server/plugins/router.js.
 */
export const admin = {
  plugin: {
    name: 'admin',
    register(server) {
      server.route([
        landingController,
        ...organisationRoutes,
        ...deliveryGroupRoutes,
        ...peopleRoutes,
        ...referenceListRoutes
      ])
    }
  }
}
