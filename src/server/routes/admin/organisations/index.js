import {
  addOrganisationController,
  addOrganisationPageController
} from './add-controller.js'
import { changeOrganisationRoutes } from './change-controller.js'
import { organisationController } from './detail-controller.js'
import { organisationListController } from './list-controller.js'

/**
 * The organisation pages' routes (UI-PAGES.md section 6.2): the list, add,
 * one organisation, and a page to change each of its answers.
 */
export const organisationRoutes = [
  organisationListController,
  addOrganisationPageController,
  addOrganisationController,
  organisationController,
  ...changeOrganisationRoutes
]
