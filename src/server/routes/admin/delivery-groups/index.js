import {
  addDeliveryGroupController,
  addDeliveryGroupPageController
} from './add-controller.js'
import { changeDeliveryGroupRoutes } from './change-controller.js'
import { deliveryGroupController } from './detail-controller.js'
import { deliveryGroupListController } from './list-controller.js'

/**
 * The delivery group pages' routes (UI-PAGES.md section 6.3): the list, add,
 * one delivery group, and a page to change its name and its description.
 */
export const deliveryGroupRoutes = [
  deliveryGroupListController,
  addDeliveryGroupPageController,
  addDeliveryGroupController,
  deliveryGroupController,
  ...changeDeliveryGroupRoutes
]
