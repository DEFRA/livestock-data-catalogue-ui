import { isSafeRedirect } from '#/server/common/helpers/is-safe-redirect.js'

const defaultReturnPath = '/'
const authPathPrefix = '/auth/'
const placeholderOrigin = 'https://service.invalid'

export const maxReturnPathLength = 2000

function decodedPathname(returnPath) {
  try {
    return decodeURIComponent(URL.parse(returnPath, placeholderOrigin).pathname)
  } catch {
    return null
  }
}

export function safeReturnPath(returnPath) {
  if (!isSafeRedirect(returnPath)) {
    return defaultReturnPath
  }

  const pathname = decodedPathname(returnPath)
  if (pathname === null || pathname.startsWith(authPathPrefix)) {
    return defaultReturnPath
  }
  return returnPath
}
