const placeholderOrigin = 'https://service.invalid'

export function isSafeRedirect(url) {
  if (!url || typeof url !== 'string') {
    return false
  }
  if (!url.startsWith('/') || url.startsWith('//')) {
    return false
  }

  const parsed = URL.parse(url, placeholderOrigin)
  return (
    parsed?.origin === placeholderOrigin &&
    `${parsed.pathname}${parsed.search}${parsed.hash}` === url
  )
}
