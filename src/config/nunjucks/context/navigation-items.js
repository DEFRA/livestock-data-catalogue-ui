import { authPaths } from '#/server/common/constants/auth-paths.js'

export const navigationItems = [
  {
    text: 'Data assets',
    href: '/data-assets',
    isBuilt: true,
    isVisibleTo: () => true
  },
  {
    text: 'Your data assets',
    href: '/manage/data-assets',
    isBuilt: true,
    isVisibleTo: (capabilities) => capabilities.canManageDataAssets
  },
  {
    text: 'Manage the catalogue',
    href: '/admin',
    isBuilt: true,
    isVisibleTo: (capabilities) => capabilities.canAdministerCatalogue
  }
]

export const signOutItem = Object.freeze({
  text: 'Sign out',
  href: authPaths.signOut
})
