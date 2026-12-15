const entities = new Map([
  ['&', '&amp;'],
  ['<', '&lt;'],
  ['>', '&gt;'],
  ['"', '&quot;'],
  ["'", '&#39;']
])
const specialCharacters = /[&<>"']/g

export function escapeHtml(text) {
  if (text === null || text === undefined) {
    return ''
  }
  if (typeof text !== 'string' && typeof text !== 'number') {
    throw new TypeError('Only text or a number can be put into markup')
  }

  return String(text).replaceAll(specialCharacters, (character) =>
    entities.get(character)
  )
}
