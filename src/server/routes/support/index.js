import {
  accessibilityStatementController,
  privacyController,
  reportAProblemController
} from './controller.js'

/**
 * Sets up the pages that help people: report a problem, the accessibility
 * statement and the privacy notice. Anyone can open them, signed in or not.
 * The cookies page is in ../cookies. These routes are registered in
 * src/server/plugins/router.js.
 */
export const support = {
  plugin: {
    name: 'support',
    register(server) {
      server.route([
        reportAProblemController,
        accessibilityStatementController,
        privacyController
      ])
    }
  }
}
