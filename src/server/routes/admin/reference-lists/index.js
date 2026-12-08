import { addReferenceValueRoutes } from './add-controller.js'
import {
  referenceListController,
  referenceListsController
} from './list-controllers.js'

/**
 * The reference list pages' routes (UI-PAGES.md section 6.5): the 16 lists,
 * one list's values, and a page to add a value for each of the 13 lists that
 * take new values.
 */
export const referenceListRoutes = [
  referenceListsController,
  referenceListController,
  ...addReferenceValueRoutes
]
