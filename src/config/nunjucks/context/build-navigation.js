import { navigationItems, signOutItem } from './navigation-items.js'
import { describeCapabilities } from '#/server/common/helpers/catalogue-api/capabilities.js'

function markWhereTheUserIs({ text, href }, path) {
  if (path === href) {
    return { text, href, current: true }
  }

  return typeof path === 'string' && path.startsWith(`${href}/`)
    ? { text, href, active: true }
    : { text, href }
}

export function buildNavigation(request, items = navigationItems) {
  if (!request?.auth?.isAuthenticated) {
    return []
  }

  const capabilities = request.app?.userCapabilities ?? describeCapabilities()

  return [
    ...items
      .filter((item) => item.isBuilt && item.isVisibleTo(capabilities))
      .map((item) => markWhereTheUserIs(item, request.path)),
    { ...signOutItem }
  ]
}
