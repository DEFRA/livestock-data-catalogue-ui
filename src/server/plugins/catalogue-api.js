import { createCatalogueApiClient } from '#/server/common/helpers/catalogue-api/client.js'
import { respondToCatalogueApiError } from '#/server/common/helpers/catalogue-api/error-response.js'

/**
 * Gives every request a client for the catalogue API, `request.catalogueApi`
 * (UD5), and shows the right page for an API error that no page handled
 * (UD7). The client reads the user's access token from the request's own
 * session when it makes a call.
 *
 * Register it before the error pages plugin: extensions run in the order they
 * were added, and the error pages must see the page chosen here.
 * @satisfies {import('@hapi/hapi').Plugin}
 */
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
