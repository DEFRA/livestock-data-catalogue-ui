import { navigationItems, signOutItem } from './navigation-items.js'
import { describeCapabilities } from '#/server/common/helpers/catalogue-api/capabilities.js'

/**
 * Builds the service navigation links for a page.
 *
 * Every page the catalogue links to needs sign-in, so a user who isn't signed
 * in sees no links. A signed-in user sees the links to pages that are built
 * and that their capabilities from the API's GET /v1/me allow (UD4), then
 * "Sign out". With no capabilities, such as on an error page drawn before they
 * were read, only what everyone may see is shown.
 * @param {import('@hapi/hapi').Request} [request]
 * @param {import('./navigation-items.js').NavigationItem[]} [items] - for tests
 * @returns {{ text: string, href: string }[]}
 */
export function buildNavigation(request, items = navigationItems) {
  if (!request?.auth?.isAuthenticated) {
    return []
  }

  const capabilities = request.app?.userCapabilities ?? describeCapabilities()

  return [
    ...items
      .filter((item) => item.isBuilt && item.isVisibleTo(capabilities))
      .map(({ text, href }) => ({ text, href })),
    { ...signOutItem }
  ]
}
