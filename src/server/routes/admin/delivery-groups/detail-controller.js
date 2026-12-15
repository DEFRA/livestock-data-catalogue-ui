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
