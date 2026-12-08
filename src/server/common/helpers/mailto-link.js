/**
 * Builds a mailto link, with a subject if one is given. Both parts are
 * encoded, so an address or a subject with `?`, `&`, `#` or a line break can't
 * add a part to the link or a header to the message. The `@` between the name
 * and the domain stays, as mail programs expect.
 * @param {string} address - an email address
 * @param {string} [subject]
 * @returns {string}
 */
export function buildMailtoLink(address, subject) {
  const separator = address.lastIndexOf('@')
  const name = encodeURIComponent(address.slice(0, separator))
  const domain = encodeURIComponent(address.slice(separator + 1))
  const link = `mailto:${name}@${domain}`

  return subject === undefined
    ? link
    : `${link}?subject=${encodeURIComponent(subject)}`
}
