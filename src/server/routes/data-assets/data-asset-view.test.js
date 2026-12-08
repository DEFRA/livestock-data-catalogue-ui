import {
  dataAssetDocument,
  ids,
  includedRecord
} from '#/test-helpers/data-asset-fixtures.js'
import { buildDataAssetPage, isVisibleDataAsset } from './data-asset-view.js'

const today = '2026-12-08'

function listOf(...entries) {
  return new Map(entries.map(([id, record]) => [id, { id, ...record }]))
}

/** The lists of names the page reads, with the values the fixture uses. */
function lists() {
  return {
    dataAssetTypes: listOf(['MASTER_DATA', { name: 'Master Data' }]),
    domains: listOf(['ANIMAL', { name: 'Animal' }]),
    categories: listOf(['MOVEMENT', { name: 'Animal Movement' }]),
    jurisdictions: listOf(['GB-ENG', { name: 'England' }]),
    dataAssetLifecycleStates: listOf(['ACTIVE', { name: 'Active' }]),
    updateFrequencies: listOf(['DAILY', { name: 'Daily' }]),
    securityClassifications: listOf(['OFFICIAL', { name: 'OFFICIAL' }]),
    relationshipTypes: listOf(['DERIVED_FROM', { name: 'Derived from' }]),
    distributionTypes: listOf(['API', { name: 'API' }]),
    accessMethods: listOf(['REST_API', { name: 'REST API' }]),
    distributionFormats: listOf([
      'JSON',
      { name: 'JSON', mediaType: 'application/json' }
    ]),
    authenticationMethods: listOf(['OAUTH2', { name: 'OAuth 2.0' }]),
    licences: listOf(['OGL', { name: 'Open Government Licence' }]),
    organisations: listOf([ids.agency, { name: 'Example Agency' }])
  }
}

function pageFor(document, overrides = {}) {
  return buildDataAssetPage(document, { ...lists(), ...overrides }, today)
}

function rowKeys(section) {
  return section.rows.map(({ key }) => key)
}

describe('#buildDataAssetPage', () => {
  test('Should read a data asset the way the page needs it', () => {
    const page = pageFor(dataAssetDocument())

    expect(page.title).toBe('Example Animal Movements')
    expect(page.manageHref).toBeNull()
    expect(page.isDeprecated).toBe(false)
    expect(page.replacement).toBeNull()
    expect(page.sections.map(({ id }) => id)).toEqual([
      'about',
      'coverage',
      'responsibility',
      'access'
    ])
    expect(page.distributions.map(({ name }) => name)).toEqual([
      'Example Movements API',
      'Example Movements Events'
    ])
  })

  test('Should use today in London when no date is given', () => {
    const page = buildDataAssetPage(dataAssetDocument(), lists())

    expect(page.sections.map(({ id }) => id)).toContain('responsibility')
  })

  test.each(['DRAFT', 'RETIRED'])(
    'Should say a %s data asset is not visible, so it is Page not found',
    (state) => {
      expect(isVisibleDataAsset(dataAssetDocument({ state }))).toBe(false)
    }
  )

  test.each(['PUBLISHED', 'DEPRECATED'])(
    'Should say a %s data asset is visible',
    (state) => {
      expect(isVisibleDataAsset(dataAssetDocument({ state }))).toBe(true)
    }
  )

  test('Should say a data asset with no publication state is not visible, because it fails closed', () => {
    const document = dataAssetDocument()
    delete document.data.relationships.publicationState

    expect(isVisibleDataAsset(document)).toBe(false)
  })

  describe('A record the API sent with no attributes', () => {
    test('Should leave out a distribution’s rows, and show it by a fixed name', () => {
      const document = dataAssetDocument()
      const distribution = includedRecord(
        document,
        'distributions',
        ids.apiDistribution
      )
      delete distribution.attributes
      distribution.relationships = {}

      const [card] = pageFor(document).distributions

      expect(card).toEqual({ name: 'Distribution', rows: [] })
    })

    test('Should show a distribution with no format, licence or data service as rows for what it has', () => {
      const document = dataAssetDocument()
      const distribution = includedRecord(
        document,
        'distributions',
        ids.apiDistribution
      )
      distribution.relationships = {}

      const [card] = pageFor(document).distributions

      expect(card.rows.map(({ key }) => key)).toEqual([
        'Description',
        'Version',
        'Access link',
        'Download link',
        'Size'
      ])
    })

    test('Should show a format with no media type by its name', () => {
      const document = dataAssetDocument()
      const [card] = pageFor(document, {
        distributionFormats: listOf(['JSON', { name: 'JSON' }])
      }).distributions

      expect(card.rows.find(({ key }) => key === 'Format').text).toBe('JSON')
    })

    test('Should not count an assignment or custodian with no dates as current', () => {
      const document = dataAssetDocument()
      for (const record of document.included) {
        if (
          record.type === 'dataAssetGovernanceAssignments' ||
          record.type === 'dataAssetCustodians'
        ) {
          delete record.attributes
        }
      }

      const responsibility = pageFor(document).sections.find(
        ({ id }) => id === 'responsibility'
      )

      expect(rowKeys(responsibility)).toEqual([
        'Owning organisation',
        'Delivery group'
      ])
    })

    test('Should show no link for a relationship with no attributes', () => {
      const document = dataAssetDocument()
      for (const record of document.included) {
        if (record.type === 'dataAssetRelationships') {
          delete record.attributes
        }
      }

      expect(pageFor(document).relatedGroups).toEqual([])
    })
  })

  describe('Organisations that are not included', () => {
    test('Should name a custodian from the list of organisations', () => {
      const document = dataAssetDocument()
      document.included = document.included.filter(
        ({ id }) => id !== ids.custodianAgency
      )
      const custodian = includedRecord(
        document,
        'dataAssetCustodians',
        '00000000-0000-4000-8000-000000000801'
      )
      custodian.relationships.organisation.data.id = ids.agency

      const responsibility = pageFor(document).sections.find(
        ({ id }) => id === 'responsibility'
      )

      expect(
        responsibility.rows.find(({ key }) => key === 'Data custodian').text
      ).toBe('Example Agency')
    })

    test('Should leave out a custodian whose organisation has no name, rather than show an empty row', () => {
      const document = dataAssetDocument()
      delete includedRecord(document, 'organisations', ids.custodianAgency)
        .attributes

      const responsibility = pageFor(document).sections.find(
        ({ id }) => id === 'responsibility'
      )

      expect(rowKeys(responsibility)).not.toContain('Data custodian')
    })

    test('Should name the owning organisation from the list when it is not included, and leave the row out when no list has it', () => {
      const document = dataAssetDocument()
      document.included = document.included.filter(
        ({ id }) => id !== ids.agency
      )

      const named = pageFor(document).sections.find(
        ({ id }) => id === 'responsibility'
      )
      const unnamed = pageFor(document, {
        organisations: new Map()
      }).sections.find(({ id }) => id === 'responsibility')

      expect(named.rows[0]).toMatchObject({
        key: 'Owning organisation',
        text: 'Example Agency'
      })
      expect(rowKeys(unnamed)).not.toContain('Owning organisation')
    })
  })

  describe('Rows with empty text', () => {
    test('Should leave out a delivery group with an empty name, and information asset rows with empty text', () => {
      const document = dataAssetDocument()
      document.included.push({
        type: 'deliveryGroups',
        id: ids.deliveryGroup,
        attributes: { name: '' }
      })
      document.included = document.included.filter(
        (record) =>
          !(
            record.type === 'deliveryGroups' &&
            record.attributes.name === 'Example Delivery Group'
          )
      )
      const information = includedRecord(
        document,
        'informationAssets',
        ids.informationAsset
      )
      information.attributes.retentionPeriodDescription = '  '
      information.relationships.securityClassification = { data: null }

      const page = pageFor(document)
      const responsibility = page.sections.find(
        ({ id }) => id === 'responsibility'
      )
      const access = page.sections.find(({ id }) => id === 'access')

      expect(rowKeys(responsibility)).not.toContain('Delivery group')
      expect(rowKeys(access)).not.toContain('Security classification')
      expect(rowKeys(access)).not.toContain('Retention period')
    })
  })
})
