export function buildMailtoLink(address, subject) {
  const separator = address.lastIndexOf('@')
  const name = encodeURIComponent(address.slice(0, separator))
  const domain = encodeURIComponent(address.slice(separator + 1))
  const link = `mailto:${name}@${domain}`

  return subject === undefined
    ? link
    : `${link}?subject=${encodeURIComponent(subject)}`
}
