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
 * @param {unknown} text - anything, which is made text first
 * @returns {string} the text with `&`, `<`, `>`, `"` and `'` made harmless
 */
export function escapeHtml(text) {
  return String(text).replaceAll(specialCharacters, (character) =>
    entities.get(character)
  )
}
