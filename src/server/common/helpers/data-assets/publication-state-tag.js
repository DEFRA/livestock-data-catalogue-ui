/**
 * How a publication state shows as a GOV.UK tag, in one place for the whole
 * service: the catalogue pages and the manage pages (UI-PAGES.md sections 4 and
 * 5). The colours follow the interim decision of 8 December 2026: green for
 * Published, yellow for Deprecated, and grey for Draft and Retired, never red
 * for Retired. The designer confirms them (UQ8). A state's name comes from the
 * publication states list, except where a page only ever says "Deprecated".
 */

export const publicationStates = Object.freeze({
  draft: 'DRAFT',
  published: 'PUBLISHED',
  deprecated: 'DEPRECATED',
  retired: 'RETIRED'
})

const unknownStateClasses = 'govuk-tag--grey'
const tagClasses = new Map([
  [publicationStates.draft, 'govuk-tag--grey'],
  [publicationStates.published, 'govuk-tag--green'],
  [publicationStates.deprecated, 'govuk-tag--yellow'],
  [publicationStates.retired, 'govuk-tag--grey']
])

/**
 * The colour class of a state's tag.
 * @param {string|null} code - a publication state's code
 * @returns {string} grey for a state this doesn't know
 */
export function publicationStateClasses(code) {
  return tagClasses.get(code) ?? unknownStateClasses
}

/**
 * @param {string|null} code - a publication state's code
 * @param {Map<string, string>} names - from the publication states list
 * @returns {{ text: string, classes: string }} the parameters of govukTag
 */
export function publicationStateTag(code, names) {
  return {
    text: names.get(code) ?? 'State not available',
    classes: publicationStateClasses(code)
  }
}
