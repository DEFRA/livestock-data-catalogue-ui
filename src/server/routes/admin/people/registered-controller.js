import { feedbackContact } from '#/server/common/helpers/feedback-contact.js'
import { adminOptions } from '../admin-route.js'
import { redirectTo } from '#/server/common/helpers/forms/list-pages.js'
import {
  findAddress,
  peopleAddress,
  registeredAddress
} from './people-paths.js'
import { takeRegistered } from './registration-state.js'

export const registeredController = {
  method: 'GET',
  path: registeredAddress,
  options: adminOptions(),
  handler(request, h) {
    const name = takeRegistered(request)
    if (name === null) {
      return redirectTo(h, peopleAddress)
    }

    return h.view('admin/people/registered', {
      pageTitle: `${name} has been registered`,
      panelTitle: `${name} has been registered`,
      registerAnotherHref: findAddress,
      peopleHref: peopleAddress,
      feedbackHref: '/report-a-problem',
      ...feedbackContact('registering a person')
    })
  }
}
