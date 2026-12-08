import { dataAssetPath } from '#/server/common/helpers/catalogue-api/path-patterns.js'
import {
  dataAssetDocument,
  publicationChecksDocument
} from '#/server/common/helpers/catalogue-api/response-schemas.js'
import { referenceNames } from '#/server/common/helpers/data-assets/names.js'
import { todayInLondon } from '#/server/common/helpers/london-date.js'
import { linksFor } from '../manage-pages.js'
import { manageAddress } from '../manage-paths.js'
import { takeDraftAgain, takeManageMessage } from '../manage-message.js'
import { assertCanManage, dataAssetOptions } from '../manage-route.js'
import { buildOverviewPage } from './overview-view.js'
import { workOutTaskStatuses } from './task-list.js'

/**
 * Logs the checks the UI doesn't know, so a new backend check never hides
 * (UI-PAGES.md section 3.3). Only the code and member go in the log.
 */
function logUnrecognised(request, unrecognised) {
  if (unrecognised.length > 0) {
    const checks = unrecognised
      .map(({ code, member }) => `${code} (${member})`)
      .join(', ')
    request.logger.warn(
      `The publication checks include ones the UI does not know: ${checks}`
    )
  }
}

/**
 * A data asset's overview (UI-PAGES.md section 5.3): its task list, with each
 * task's status from the API's publication checks, and the links to manage it,
 * in every publication state. It is "Page not found" for anyone who doesn't
 * manage the data asset, and for a data asset the API refuses or doesn't know.
 */
export const overviewController = {
  method: 'GET',
  path: `${manageAddress}/{identifier}`,
  options: dataAssetOptions(),
  async handler(request, h) {
    const client = request.catalogueApi
    const { identifier } = request.params

    const [{ body }, { body: checks }, publicationStates, lifecycleStates] =
      await Promise.all([
        client.get(dataAssetPath(identifier), {
          query: { include: 'governanceAssignments' },
          schema: dataAssetDocument
        }),
        client.get(dataAssetPath(identifier, 'publication-checks'), {
          schema: publicationChecksDocument
        }),
        referenceNames(client, 'publicationStates'),
        referenceNames(client, 'dataAssetLifecycleStates')
      ])
    assertCanManage(request, body)

    const progress = workOutTaskStatuses(
      body.data,
      checks.data.attributes.outstandingChecks
    )
    logUnrecognised(request, progress.unrecognised)

    return h.view(
      'manage/overview/overview',
      buildOverviewPage({
        document: body,
        progress,
        names: { publicationStates, lifecycleStates },
        links: linksFor(identifier),
        today: todayInLondon(),
        message: takeManageMessage(request),
        draftAgain: takeDraftAgain(request)
      })
    )
  }
}
