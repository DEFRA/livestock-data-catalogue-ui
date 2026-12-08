import { findController, findPageController } from './find-controller.js'
import { peopleListController } from './list-controller.js'
import {
  registerController,
  registerPageController
} from './register-controller.js'
import { registeredController } from './registered-controller.js'
import {
  chooseController,
  resultsPageController
} from './results-controller.js'

/**
 * The people pages' routes (UI-PAGES.md section 6.4): the list, finding
 * someone in Microsoft Entra ID, choosing them, registering them with their
 * organisation, and the outcome page.
 */
export const peopleRoutes = [
  peopleListController,
  findPageController,
  findController,
  resultsPageController,
  chooseController,
  registerPageController,
  registerController,
  registeredController
]
