import { dataAssetController } from './data-asset-controller.js'
import { searchController } from './search-controller.js'

export const dataAssets = {
  plugin: {
    name: 'data-assets',
    register(server) {
      server.route([searchController, dataAssetController])
    }
  }
}
