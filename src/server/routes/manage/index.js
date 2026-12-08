import {
  createController,
  createPageController
} from './create/create-controller.js'
import { yourDataAssetsController } from './your-data-assets/list-controller.js'

/**
 * Sets up the manage pages (UI-PAGES.md section 5), for data stewards and
 * catalogue administrators. These routes are registered in
 * src/server/plugins/router.js.
 */
export const manage = {
  plugin: {
    name: 'manage',
    register(server) {
      server.route([
        yourDataAssetsController,
        createPageController,
        createController
      ])
    }
  }
}
