import { systemRoleCode } from '#/server/common/helpers/catalogue-api/change-history-schema.js'
import {
  capitalised,
  formatCalendarDate,
  truncateText
} from '#/server/common/helpers/format-values.js'

export const maxValueLength = 100
const noValue = 'none'
const calendarDatePattern = /^\d{4}-\d{2}-\d{2}$/
const wordBoundary = /([a-z0-9])([A-Z])/g
const changed = 'CHANGED'
const publicationState = 'publicationState'
const commaSpace = ', '
const madeByService = 'Livestock Data Catalogue (automatic change)'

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

const itemNouns = new Map([
  ['categories', 'Category'],
  ['keywords', 'Keyword'],
  ['jurisdictions', 'Jurisdiction'],
  ['distributions', 'Distribution'],
  ['governanceAssignments', 'Assignment'],
  ['custodians', 'Data custodian'],
  ['dataAssetRelationships', 'Related resource']
])

function labelFromMember(member) {
  return capitalised(member.replaceAll(wordBoundary, '$1 $2').toLowerCase())
}

function wordsOf(code) {
  return code.toLowerCase().replaceAll('_', ' ')
}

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
  if (typeof value !== 'string') {
    return ''
  }

  return calendarDatePattern.test(value)
    ? (formatCalendarDate(value) ?? value)
    : value
}

export function formatChangeValue(value) {
  if (value === null || value === undefined) {
    return null
  }

  return truncateText(textOfValue(value), maxValueLength)
}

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
