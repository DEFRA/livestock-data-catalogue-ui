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

const sectionRoutes = sections
  .filter(({ isBuilt }) => isBuilt)
  .map(sectionController)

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
