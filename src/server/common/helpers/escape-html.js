/**
 * Escapes text for HTML, for the few places that build markup from API data
 * (a message with a word in another language marked with `lang`, which the
 * GOV.UK components take as `html`). Everything else is shown through the
 * components' `text` options, which Nunjucks escapes.
 */

const entities = new Map([
  ['&', '&amp;'],
  ['<', '&lt;'],
  ['>', '&gt;'],
  ['"', '&quot;'],
  ["'", '&#39;']
])
const specialCharacters = /[&<>"']/g

/**
 * @param {string|number|null|undefined} text - nothing is the empty text, and
 * anything else (an object or a list) is a mistake in the code, which throws
 * @returns {string} the text with `&`, `<`, `>`, `"` and `'` made harmless
 */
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
