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
