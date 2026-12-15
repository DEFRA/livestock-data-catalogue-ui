import { adminOptions } from './admin-route.js'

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
