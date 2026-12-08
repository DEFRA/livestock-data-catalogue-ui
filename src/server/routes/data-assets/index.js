import { dataAssetController } from './data-asset-controller.js'
import { searchController } from './search-controller.js'

/**
 * Sets up the catalogue's data asset pages: search (U9) and a data asset's
 * own page (U10). These routes are registered in
 * src/server/plugins/router.js.
 */
export const dataAssets = {
  plugin: {
    name: 'data-assets',
    register(server) {
      server.route([searchController, dataAssetController])
    }
  }
}
