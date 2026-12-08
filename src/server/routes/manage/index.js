import {
  createController,
  createPageController
} from './create/create-controller.js'
import { isPageBuilt } from './manage-pages.js'
import { overviewController } from './overview/overview-controller.js'
import { previewController } from './preview/preview-controller.js'
import { sectionController } from './sections/section-controller.js'
import { sectionPages } from './sections/section-pages.js'
import { yourDataAssetsController } from './your-data-assets/list-controller.js'

/**
 * The section summaries that are built: the sections whose page the registry
 * says exists (manage-pages.js). A section that isn't built has no route, so
 * it is "Page not found" and no page links to it.
 */
const sectionRoutes = [...sectionPages.keys()]
  .filter((path) => isPageBuilt(path))
  .map(sectionController)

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
        ...sectionRoutes
      ])
    }
  }
}
