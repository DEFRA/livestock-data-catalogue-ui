export const publicationStates = Object.freeze({
  draft: 'DRAFT',
  published: 'PUBLISHED',
  deprecated: 'DEPRECATED',
  retired: 'RETIRED'
})

const grey = 'govuk-tag--grey'
const unknownStateClasses = grey
const tagClasses = new Map([
  [publicationStates.draft, grey],
  [publicationStates.published, 'govuk-tag--green'],
  [publicationStates.deprecated, 'govuk-tag--yellow'],
  [publicationStates.retired, grey]
])

export function publicationStateClasses(code) {
  return tagClasses.get(code) ?? unknownStateClasses
}

export function publicationStateTag(code, names) {
  return {
    text: names.get(code) ?? 'State not available',
    classes: publicationStateClasses(code)
  }
}
