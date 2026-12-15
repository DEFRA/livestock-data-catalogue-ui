import {
  accessibilityStatementController,
  privacyController,
  reportAProblemController
} from './controller.js'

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
