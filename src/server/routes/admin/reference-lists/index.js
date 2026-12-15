import { addReferenceValueRoutes } from './add-controller.js'
import {
  referenceListController,
  referenceListsController
} from './list-controllers.js'

export const referenceListRoutes = [
  referenceListsController,
  referenceListController,
  ...addReferenceValueRoutes
]
