import {
  createController,
  createPageController
} from './create/create-controller.js'
import { sections } from './manage-sections.js'
import { overviewController } from './overview/overview-controller.js'
import { previewController } from './preview/preview-controller.js'
import { sectionController } from './sections/section-controller.js'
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
