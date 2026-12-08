import {
  relatedId,
  relatedIds,
  relatedResource,
  relatedResources
} from '#/server/common/helpers/catalogue-api/json-api.js'
import { formatCalendarDate } from '#/server/common/helpers/format-values.js'
import { searchAddress } from '#/server/common/helpers/data-assets/search-address.js'
import {
  compact,
  dateRow,
  itemsRow,
  linkRow,
  nameIn,
  sourceRow,
  textRow
} from './data-asset-rows.js'
import {
  currentCustodianNames,
  currentOwnersAndStewards,
  describePerson
} from './data-asset-people.js'

/**
 * The 4 sections of the data asset page (UI-PAGES.md section 4.3), each a list
 * of rows with no empty ones. Names come from the reference lists, and the
 * approver is never shown or asked for: the API gives it to managers only.
 */

// Languages other than the page's, which need a lang attribute (WCAG 3.1.2)
const pageLanguage = 'en'
// The shape of a BCP 47 language tag: a language of 2 to 8 letters and up to 3
// more parts of 1 to 8 letters or numbers. Only a tag of this shape is written
// into a lang attribute; anything else leaves the keyword unmarked
const languageTagPattern = /^[A-Za-z]{2,8}(?:-[A-Za-z0-9]{1,8}){0,3}$/

function namesOf(list, codes) {
  return codes.map((code) => nameIn(list, code)).filter(Boolean)
}

function isOtherLanguage(languageCode) {
  return (
    typeof languageCode === 'string' &&
    languageTagPattern.test(languageCode) &&
    languageCode !== pageLanguage
  )
}

export function keywordItems({ data, included }) {
  return relatedResources(data, 'keywords', included)
    .filter(({ attributes }) => typeof attributes?.name === 'string')
    .map(({ attributes: { name, languageCode } }) =>
      isOtherLanguage(languageCode)
        ? { text: name, lang: languageCode }
        : { text: name }
    )
}

function aboutRows(context) {
  const { data, lists } = context

  return compact([
    textRow(
      'Data asset type',
      nameIn(lists.dataAssetTypes, relatedId(data, 'dataAssetType'))
    ),
    textRow('Domain', nameIn(lists.domains, relatedId(data, 'domain'))),
    itemsRow(
      'Categories',
      namesOf(lists.categories, relatedIds(data, 'categories')).map((text) => ({
        text
      }))
    ),
    itemsRow('Keywords', keywordItems(context)),
    textRow('Identifier', data.id),
    textRow('Version', data.attributes.versionNumber)
  ])
}

export function timePeriod(start, end) {
  const from = formatCalendarDate(start)
  const to = formatCalendarDate(end)

  if (from && to) {
    return `${from} to ${to}`
  }
  if (from) {
    return `From ${from}`
  }
  return to ? `Until ${to}` : undefined
}

// "[date] by [name]", or by the directory's wording when it couldn't give the
// name (UI-PAGES.md section 1). With no reviewer included, the date alone
function lastReviewed({ data, included }) {
  const date = formatCalendarDate(data.attributes.lastReviewedDate)
  const reviewer = relatedResource(data, 'lastReviewedBy', included)

  if (!date || !reviewer) {
    return date
  }
  return `${date} by ${describePerson(reviewer)}`
}

function coverageRows({ data, lists, included }) {
  const { attributes } = data

  return compact([
    itemsRow(
      'Jurisdictions',
      namesOf(lists.jurisdictions, relatedIds(data, 'jurisdictions')).map(
        (text) => ({ text })
      )
    ),
    textRow('Spatial coverage', attributes.spatialCoverageDescription),
    textRow(
      'Time period',
      timePeriod(attributes.coverageStartDate, attributes.coverageEndDate)
    ),
    dateRow('Valid from', attributes.validFromDate),
    // Without a Valid To Date, a data asset is valid with no end date (S06)
    textRow(
      'Valid to',
      formatCalendarDate(attributes.validToDate) ?? 'No end date'
    ),
    textRow(
      'Update frequency',
      nameIn(lists.updateFrequencies, relatedId(data, 'updateFrequency'))
    ),
    dateRow('Created', attributes.creationDate),
    dateRow('Accepted', attributes.acceptanceDate),
    dateRow('Last updated', attributes.modificationDate),
    dateRow('Metadata last updated', attributes.metadataDate),
    textRow('Last reviewed', lastReviewed({ data, included })),
    dateRow('Next review', attributes.nextReviewDate)
  ])
}

// An organisation or delivery group links to the search for its data assets
function searchLinkRow(key, parameter, id, name) {
  return typeof name === 'string'
    ? linkRow(key, searchAddress({ selected: { [parameter]: [id] } }), name)
    : null
}

function peopleRow(key, people) {
  return people.length > 0 ? { key, kind: 'people', people } : null
}

function custodiansRow(names) {
  return names.length > 1
    ? itemsRow(
        'Data custodians',
        names.map((text) => ({ text }))
      )
    : textRow('Data custodian', names[0])
}

function responsibilityRows(context) {
  const { data, included, lists } = context
  const organisationId = relatedId(data, 'organisation')
  const deliveryGroupId = relatedId(data, 'deliveryGroup')
  const organisationName =
    relatedResource(data, 'organisation', included)?.attributes?.name ??
    nameIn(lists.organisations, organisationId)
  const { owners, stewards } = currentOwnersAndStewards(context)

  return compact([
    searchLinkRow(
      'Owning organisation',
      'organisation',
      organisationId,
      organisationName
    ),
    searchLinkRow(
      'Delivery group',
      'delivery-group',
      deliveryGroupId,
      relatedResource(data, 'deliveryGroup', included)?.attributes?.name
    ),
    peopleRow('Data owner', owners),
    peopleRow('Data stewards', stewards),
    custodiansRow(currentCustodianNames(context))
  ])
}

// The security classification and retention period come from the
// information asset the data asset belongs to (S25)
function informationAssetRows({ data, included, lists }) {
  const informationAsset = relatedResource(data, 'informationAsset', included)
  if (!informationAsset) {
    return []
  }

  const name = informationAsset.attributes?.name
  const source = `From the information asset ${name}`
  return compact([
    sourceRow(
      'Security classification',
      nameIn(
        lists.securityClassifications,
        relatedId(informationAsset, 'securityClassification')
      ),
      source
    ),
    sourceRow(
      'Retention period',
      informationAsset.attributes?.retentionPeriodDescription,
      source
    )
  ])
}

function accessRows(context) {
  const { data, included, lists } = context
  const creator = relatedResource(data, 'creator', included)

  return compact([
    textRow('Access rights', data.attributes.accessRightsDescription),
    textRow('Provenance', data.attributes.provenanceDescription),
    textRow('Creator', creator ? describePerson(creator) : undefined),
    ...informationAssetRows(context),
    textRow(
      'Lifecycle state',
      nameIn(lists.dataAssetLifecycleStates, relatedId(data, 'lifecycleState'))
    )
  ])
}

/**
 * @param {object} context - the data asset, what is included with it, the
 * lists of names, and today's date in London
 * @returns {{ id: string, heading: string, rows: object[] }[]} the sections that
 * have at least one row
 */
export function buildSections(context) {
  return [
    {
      id: 'about',
      heading: 'About this data asset',
      rows: aboutRows(context)
    },
    {
      id: 'coverage',
      heading: 'Coverage and dates',
      rows: coverageRows(context)
    },
    {
      id: 'responsibility',
      heading: 'Responsibility',
      rows: responsibilityRows(context)
    },
    { id: 'access', heading: 'Access and use', rows: accessRows(context) }
  ].filter(({ rows }) => rows.length > 0)
}
