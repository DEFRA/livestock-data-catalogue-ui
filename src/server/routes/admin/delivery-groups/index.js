import {
  addDeliveryGroupController,
  addDeliveryGroupPageController
} from './add-controller.js'
import { changeDeliveryGroupRoutes } from './change-controller.js'
import { deliveryGroupController } from './detail-controller.js'
import { deliveryGroupListController } from './list-controller.js'

export const deliveryGroupRoutes = [
  deliveryGroupListController,
  addDeliveryGroupPageController,
  addDeliveryGroupController,
  deliveryGroupController,
  ...changeDeliveryGroupRoutes
]
