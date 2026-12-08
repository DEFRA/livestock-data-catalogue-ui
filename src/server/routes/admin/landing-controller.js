import { adminOptions } from './admin-route.js'

/**
 * Manage the catalogue (UI-PAGES.md section 6.1): links to the administration
 * pages. Only catalogue administrators see it; everyone else sees "Page not
 * found". A link is here only when its page is built.
 */
export const landingController = {
  method: 'GET',
  path: '/admin',
  options: adminOptions(),
  handler(_request, h) {
    return h.view('admin/landing', {
      pageTitle: 'Manage the catalogue',
      links: [
        {
          href: '/admin/organisations',
          text: 'Organisations',
          description:
            'Add an organisation, or change its name, type or parent.'
        },
        {
          href: '/admin/delivery-groups',
          text: 'Delivery groups',
          description:
            'Add a delivery group to an organisation, or change its name or description.'
        },
        {
          href: '/admin/people',
          text: 'People',
          description:
            'Find someone in Microsoft Entra ID and register them with their organisation.'
        },
        {
          href: '/admin/reference-lists',
          text: 'Reference lists',
          description:
            'See the values in each list, such as domains and licences, and add new ones.'
        }
      ]
    })
  }
}
