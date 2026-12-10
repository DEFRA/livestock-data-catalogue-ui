import { systemRoleCode } from '#/server/common/helpers/catalogue-api/change-history-schema.js'
import {
  capitalised,
  formatCalendarDate,
  truncateText
} from '#/server/common/helpers/format-values.js'

/**
 * The words of one entry of a data asset's change history (UI-PAGES.md section
 * 5.17): what changed, in the plan's words ("Update frequency changed from
 * Weekly to Daily", "Distribution Movements API removed", "Published"). The API
 * gives each changed member, list item and value with codes and IDs already
 * turned into names, and the UI only writes them as sentences. The words are for
 * the designer (UQ8).
 *
 * A code the UI has no words for is still said, from the code itself
 * (`DATA_STEWARD` is "data steward"), so a code the backend adds later reads and
 * never breaks the page.
 */

// The API keeps the full old and new values; the page cuts each to this many
// characters, with "…" (UI-PAGES.md section 5.17)
export const maxValueLength = 100
const noValue = 'none'
const calendarDatePattern = /^\d{4}-\d{2}-\d{2}$/
const wordBoundary = /([a-z0-9])([A-Z])/g
const changed = 'CHANGED'
const publicationState = 'publicationState'
const commaSpace = ', '
const madeByService = 'Livestock Data Catalogue (automatic change)'

// Members the plan has other words for than the member's own
const memberLabels = new Map([
  ['titleName', 'Title'],
  ['accessRightsDescription', 'Access rights'],
  ['provenanceDescription', 'Provenance'],
  ['spatialCoverageDescription', 'Area covered'],
  ['versionNumber', 'Version'],
  ['creationDate', 'Date created'],
  ['acceptanceDate', 'Date accepted'],
  ['modificationDate', 'Date data last changed'],
  ['metadataDate', 'Catalogue entry last changed'],
  ['reviewFrequencyMonthQuantity', 'Review frequency'],
  ['dataAssetType', 'Type'],
  ['organisation', 'Owning organisation']
])

// What an item of each list is called, in the singular
const itemNouns = new Map([
  ['categories', 'Category'],
  ['keywords', 'Keyword'],
  ['jurisdictions', 'Jurisdiction'],
  ['distributions', 'Distribution'],
  ['governanceAssignments', 'Assignment'],
  ['custodians', 'Data custodian'],
  ['dataAssetRelationships', 'Related resource']
])

/** "lastReviewedDate" as "Last reviewed date" */
function labelFromMember(member) {
  return capitalised(member.replaceAll(wordBoundary, '$1 $2').toLowerCase())
}

/** "RETURNED_TO_DRAFT" as "returned to draft" */
function wordsOf(code) {
  return code.toLowerCase().replaceAll('_', ' ')
}

/**
 * @param {string} member - an attribute's name, such as updateFrequency
 * @returns {string} "Update frequency"
 */
export function memberLabel(member) {
  return memberLabels.get(member) ?? labelFromMember(member)
}

function textOfValue(value) {
  if (Array.isArray(value)) {
    return value.length === 0 ? noValue : value.join(commaSpace)
  }
  if (typeof value === 'boolean') {
    return value ? 'yes' : 'no'
  }
  if (typeof value === 'number') {
    return value.toLocaleString('en-GB')
  }
  // The schema allows only the kinds above and text, so this is text
  if (typeof value !== 'string') {
    return ''
  }

  return calendarDatePattern.test(value)
    ? (formatCalendarDate(value) ?? value)
    : value
}

/**
 * A value as the history shows it: a date as "31 March 2027", a list joined by
 * commas, yes or no, and each cut to 100 characters.
 * @param {unknown} value - as the API sends it
 * @returns {string|null} null when there is no value
 */
export function formatChangeValue(value) {
  if (value === null || value === undefined) {
    return null
  }

  return truncateText(textOfValue(value), maxValueLength)
}

/**
 * One changed member: "Update frequency changed from Weekly to Daily".
 * @param {{ attributeName: string, previousValue: unknown, newValue: unknown }} change
 * @returns {string}
 */
export function attributeLine({ attributeName, previousValue, newValue }) {
  const label = memberLabel(attributeName)
  const before = formatChangeValue(previousValue)
  const after = formatChangeValue(newValue)

  if (before === null && after === null) {
    return `${label} changed`
  }
  if (before === null) {
    return `${label} set to ${after}`
  }

  return after === null
    ? `${label} removed (it was ${before})`
    : `${label} changed from ${before} to ${after}`
}

/**
 * An item added, removed, changed or withdrawn in a list: "Distribution
 * Movements API removed". A changed item with its own changed members has a line
 * for each, "Distribution Movements API: Format changed from CSV to JSON".
 * @param {{ memberName: string, changeKindCode: string, itemName: string, attributeChanges?: object[] }} change
 * @returns {string[]}
 */
export function itemLines({
  memberName,
  changeKindCode,
  itemName,
  attributeChanges = []
}) {
  const noun = itemNouns.get(memberName) ?? labelFromMember(memberName)
  const item = `${noun} ${truncateText(itemName, maxValueLength)}`.trim()

  if (changeKindCode === changed && attributeChanges.length > 0) {
    return attributeChanges.map((change) => `${item}: ${attributeLine(change)}`)
  }

  return [`${item} ${wordsOf(changeKindCode)}`]
}

/**
 * What one entry says changed, one line for each. An action says what it was
 * first ("Published", "Deprecated"), and a change says only what changed. A
 * change of the publication state is not a line of its own for an action,
 * because the action's name says it.
 * @param {{ changeTypeCode: string, attributeChanges: object[], itemChanges: object[] }} attributes
 * @returns {string[]}
 */
export function changeLines({ changeTypeCode, attributeChanges, itemChanges }) {
  const isChange = changeTypeCode === changed
  const details = [
    ...attributeChanges
      .filter(
        ({ attributeName }) => isChange || attributeName !== publicationState
      )
      .map(attributeLine),
    ...itemChanges.flatMap(itemLines)
  ]
  const name = capitalised(wordsOf(changeTypeCode))

  if (isChange) {
    return details.length > 0 ? details : [name]
  }
  return [name, ...details]
}

/**
 * Who made the change: "[name], [role]", such as "Sam Specimen, data steward".
 * When Microsoft Entra ID could not give the name, the words say why, and the role
 * is still given. A change the service made itself (the role `SYSTEM`, such as
 * adding a starting record) with no name has no person, so it says so:
 * "Livestock Data Catalogue (automatic change)". An entry with that role that
 * does have a name still names the person, with the role in words ("Sam
 * Specimen, system"), so a mislabelled change can't hide who made it.
 * @param {{ madeByName: string|null, madeByRoleCode: string }} attributes
 * @param {{ madeByDirectoryStatus: string }} meta
 * @returns {string}
 */
export function madeBy(
  { madeByName, madeByRoleCode },
  { madeByDirectoryStatus }
) {
  if (madeByRoleCode === systemRoleCode && !madeByName) {
    return madeByService
  }

  const name =
    madeByName ||
    (madeByDirectoryStatus === 'notFound'
      ? 'No longer in Microsoft Entra ID'
      : 'Name not available')

  return `${name}${commaSpace}${wordsOf(madeByRoleCode)}`
}
