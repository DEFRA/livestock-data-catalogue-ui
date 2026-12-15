import { createCatalogueApiClient } from '#/server/common/helpers/catalogue-api/client.js'
import { respondToCatalogueApiError } from '#/server/common/helpers/catalogue-api/error-response.js'

export const catalogueApi = {
  plugin: {
    name: 'catalogue-api',
    register(server) {
      server.decorate('request', 'catalogueApi', createCatalogueApiClient, {
        apply: true
      })
      server.ext('onPreResponse', respondToCatalogueApiError)
    }
  }
}
