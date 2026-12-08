/**
 * How a publication state shows as a GOV.UK tag (UI-PAGES.md sections 5.1 and
 * 5.3). The colours follow the interim decision of 8 December 2026: green for
 * Published, yellow for Deprecated, and grey for Draft and Retired, and never
 * red for Retired. The state's name comes from the publication states list.
 */

export const publicationStates = Object.freeze({
  draft: 'DRAFT',
  published: 'PUBLISHED',
  deprecated: 'DEPRECATED',
  retired: 'RETIRED'
})

const tagClasses = new Map([
  [publicationStates.draft, 'govuk-tag--grey'],
  [publicationStates.published, 'govuk-tag--green'],
  [publicationStates.deprecated, 'govuk-tag--yellow'],
  [publicationStates.retired, 'govuk-tag--grey']
])

/**
 * @param {string|null} code - a publication state's code
 * @param {Map<string, string>} names - from the publication states list
 * @returns {{ text: string, classes: string }} the parameters of govukTag
 */
export function publicationStateTag(code, names) {
  return {
    text: names.get(code) ?? 'State not available',
    classes: tagClasses.get(code) ?? 'govuk-tag--grey'
  }
}
