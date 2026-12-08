import {
  recordPath,
  uuidSchema
} from '#/server/common/helpers/catalogue-api/path-patterns.js'
import { deliveryGroupDocument } from '#/server/common/helpers/catalogue-api/response-schemas.js'
import { recordNames } from '#/server/common/helpers/data-assets/names.js'
import { takeMessage } from '../admin-message.js'
import { adminOptions } from '../admin-route.js'
import { organisationsPath } from '#/server/common/helpers/forms/api-paths.js'
import { deliveryGroupsAddress } from './delivery-group-paths.js'
import { buildDetailView } from './delivery-group-view.js'

/**
 * One delivery group (UI-PAGES.md section 6.3): its answers, with a Change
 * link for the name and the description, and the success message of the last
 * save. An ID that isn't a UUID is "Page not found" without calling the API.
 */
export const deliveryGroupController = {
  method: 'GET',
  path: `${deliveryGroupsAddress}/{deliveryGroupId}`,
  options: adminOptions({ params: { deliveryGroupId: uuidSchema } }),
  async handler(request, h) {
    const client = request.catalogueApi
    const [{ body }, organisationNames] = await Promise.all([
      client.get(
        recordPath('delivery-groups', request.params.deliveryGroupId),
        { schema: deliveryGroupDocument }
      ),
      recordNames(client, organisationsPath)
    ])

    return h.view(
      'admin/delivery-groups/detail',
      buildDetailView({
        resource: body.data,
        organisationNames,
        message: takeMessage(request)
      })
    )
  }
}
