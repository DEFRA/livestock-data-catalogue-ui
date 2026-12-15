import {
  recordPath,
  uuidSchema
} from '#/server/common/helpers/catalogue-api/path-patterns.js'
import { organisationDocument } from '#/server/common/helpers/catalogue-api/response-schemas.js'
import {
  recordNames,
  referenceNames
} from '#/server/common/helpers/data-assets/names.js'
import { takeMessage } from '../admin-message.js'
import { adminOptions } from '../admin-route.js'
import { buildDetailView } from './organisation-detail-view.js'
import {
  organisationsAddress,
  organisationsPath
} from './organisation-paths.js'

export const organisationController = {
  method: 'GET',
  path: `${organisationsAddress}/{organisationId}`,
  options: adminOptions({ params: { organisationId: uuidSchema } }),
  async handler(request, h) {
    const client = request.catalogueApi
    const [{ body }, typeNames, names] = await Promise.all([
      client.get(recordPath('organisations', request.params.organisationId), {
        schema: organisationDocument
      }),
      referenceNames(client, 'organisationTypes'),
      recordNames(client, organisationsPath)
    ])

    return h.view(
      'admin/organisations/detail',
      buildDetailView({
        resource: body.data,
        lists: { typeNames, names },
        message: takeMessage(request)
      })
    )
  }
}
