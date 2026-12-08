/**
 * The JSON:API document the page to add a reference value sends (UI-PAGES.md
 * section 6.5).
 */

/**
 * The document that adds a value to a list. The code is the one the page
 * checked (capitals), exactly as it will be kept. An optional answer left
 * blank is left out.
 * @param {import('./reference-list-catalogue.js').ReferenceListPage} page
 * @param {Record<string, string>} values - the answers, checked and trimmed
 */
export function createDocument(page, values) {
  const members = [
    'code',
    'name',
    ...(page.hasDescription ? ['description'] : []),
    ...page.extras.map(({ id }) => id)
  ]

  return {
    data: {
      type: page.key,
      attributes: Object.fromEntries(
        members
          .filter((member) => values[member] !== '')
          .map((member) => [member, values[member]])
      )
    }
  }
}
