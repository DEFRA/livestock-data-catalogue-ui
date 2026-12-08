import { authPaths } from '#/server/common/constants/auth-paths.js'

/**
 * The service navigation's links (UI-PAGES.md section 1), and how a pull
 * request that builds a page adds its link.
 *
 * A link is shown only when its page is built, and only to someone whose
 * capabilities allow it, so the navigation never links to a "Page not found"
 * and never offers what a user can't use. Showing a link isn't a permission:
 * the API checks every request again (UD2).
 *
 * To add a link, the pull request that builds the page changes that item's
 * `isBuilt` to true. A test fails if a built item's address isn't a route.
 * "Sign out" is not here: it is always last, for every signed-in user.
 * @typedef {object} NavigationItem
 * @property {string} text
 * @property {string} href - a GET route with no parameters
 * @property {boolean} isBuilt - whether the page exists
 * @property {(capabilities: ReturnType<typeof import('#/server/common/helpers/catalogue-api/capabilities.js').describeCapabilities>) => boolean} isVisibleTo
 */

/** @type {NavigationItem[]} */
export const navigationItems = [
  {
    text: 'Data assets',
    href: '/data-assets',
    isBuilt: false,
    isVisibleTo: () => true
  },
  {
    text: 'Your data assets',
    href: '/manage/data-assets',
    isBuilt: false,
    isVisibleTo: (capabilities) => capabilities.canManageDataAssets
  },
  {
    text: 'Manage the catalogue',
    href: '/admin',
    isBuilt: false,
    isVisibleTo: (capabilities) => capabilities.canAdministerCatalogue
  }
]

export const signOutItem = Object.freeze({
  text: 'Sign out',
  href: authPaths.signOut
})
