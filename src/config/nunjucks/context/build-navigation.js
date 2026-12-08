import { authPaths } from '#/server/common/constants/auth-paths.js'

/**
 * Builds the service navigation links for a page.
 *
 * Every page the catalogue will link to needs sign-in, so a user who isn't
 * signed in sees no links. The links to the catalogue's pages (data assets,
 * your data assets and administration) join this list, by the user's role,
 * as those pages are built.
 * @param {import('@hapi/hapi').Request} [request]
 * @returns {{ text: string, href: string }[]}
 */
export function buildNavigation(request) {
  if (!request?.auth?.isAuthenticated) {
    return []
  }

  return [
    {
      text: 'Sign out',
      href: authPaths.signOut
    }
  ]
}
