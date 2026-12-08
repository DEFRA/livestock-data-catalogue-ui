import { feedbackContact } from '#/server/common/helpers/feedback-contact.js'
import { adminOptions } from '../admin-route.js'
import { redirectTo } from '#/server/common/helpers/forms/list-pages.js'
import {
  findAddress,
  peopleAddress,
  registeredAddress
} from './people-paths.js'
import { takeRegistered } from './registration-state.js'

/**
 * "Person registered": the page registering a person ends on (UI-PAGES.md
 * sections 6.4 and 5.19, UD23): a confirmation panel, what happens next, the
 * service's contact details and a link to give feedback. It shows only straight
 * after registering, which the server-side session records and the page then
 * forgets, so an address typed, a reload or the Back button never shows a
 * confirmation for something that didn't happen. Otherwise the user goes to the
 * list of people.
 */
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
