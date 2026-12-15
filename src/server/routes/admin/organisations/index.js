import {
  addOrganisationController,
  addOrganisationPageController
} from './add-controller.js'
import { changeOrganisationRoutes } from './change-controller.js'
import { organisationController } from './detail-controller.js'
import { organisationListController } from './list-controller.js'

export const organisationRoutes = [
  organisationListController,
  addOrganisationPageController,
  addOrganisationController,
  organisationController,
  ...changeOrganisationRoutes
]
