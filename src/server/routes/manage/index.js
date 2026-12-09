import { actionQuestions } from './actions/action-questions.js'
import {
  deletedController,
  deprecatedController,
  retiredController
} from './actions/outcome-controllers.js'
import {
  createController,
  createPageController
} from './create/create-controller.js'
import { sections } from './manage-sections.js'
import { isPageBuilt } from './manage-pages.js'
import { overviewController } from './overview/overview-controller.js'
import { previewController } from './preview/preview-controller.js'
import {
  publishController,
  publishPageController
} from './publish/publish-controller.js'
import { publishedController } from './publish/published-controller.js'
import { distributionQuestions } from './distributions/distribution-questions.js'
import { informationAssetQuestions } from './information-asset/information-asset-questions.js'
import { questions } from './questions/definitions/index.js'
import { relatedQuestions } from './related-resources/related-questions.js'
import { questionRoutes } from './questions/question-routes.js'
import { responsibilityQuestions } from './responsibility/responsibility-questions.js'
import { sectionController } from './sections/section-controller.js'
import { historyController } from './history/history-controller.js'
import { yourDataAssetsController } from './your-data-assets/list-controller.js'

/**
 * The section summaries that are built: the sections of the table that say
 * so (manage-sections.js). A section that isn't built has no route, so it is
 * "Page not found" and no page links to it.
 */
const sectionRoutes = sections
  .filter(({ isBuilt }) => isBuilt)
  .map(sectionController)

/**
 * The question pages that are built (UI-PAGES.md sections 5.5 to 5.9): the
 * questions that the registry says are (manage-pages.js), for the same reason.
 */
const questionPageRoutes = [
  ...questions,
  ...responsibilityQuestions,
  ...distributionQuestions,
  ...informationAssetQuestions,
  ...relatedQuestions,
  ...actionQuestions
]
  .filter(({ path }) => isPageBuilt(path))
  .flatMap(questionRoutes)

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
        createController,
        overviewController,
        previewController,
        publishPageController,
        publishController,
        publishedController,
        deprecatedController,
        retiredController,
        deletedController,
        historyController,
        ...sectionRoutes,
        ...questionPageRoutes
      ])
    }
  }
}
