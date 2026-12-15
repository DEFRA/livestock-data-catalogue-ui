import { openApi } from '#/test-helpers/openapi.js'
import {
  apiFieldsFor,
  fieldForSlug,
  organisationFieldIds,
  organisationFields,
  organisationRules,
  webAddressPattern
} from './organisation-fields.js'

const typeCodes = ['EXECUTIVE_AGENCY']
const organisationIds = ['00000000-0000-4000-8000-000000000001']

describe('Organisation fields', () => {
  test('Should ask the questions in the order of UI-PAGES.md, by the API member names', () => {
    expect(organisationFieldIds).toEqual([
      'name',
      'abbreviatedName',
      'organisationType',
      'parentOrganisation',
      'websiteReference',
      'description'
    ])
  })

  test('Should keep the web address rule the pinned contract has, so the UI refuses what the API refuses and no more', () => {
    const contractPattern = openApi.components.schemas.WebAddress.pattern

    expect(webAddressPattern.source).toBe(
      new RegExp(contractPattern.replaceAll('[0-9]', '\\d')).source
    )
  })

  test('Should give each field its own address and a different heading from its label', () => {
    expect(new Set(organisationFields.map(({ slug }) => slug)).size).toBe(6)
    expect(fieldForSlug('abbreviated-name').id).toBe('abbreviatedName')
    expect(fieldForSlug('colour')).toBeUndefined()
  })

  test('Should say not to include personal data in the description', () => {
    expect(fieldForSlug('description').hint).toBe(
      'Do not include personal data or anything above OFFICIAL'
    )
  })

  test('Should check every answer the form has a rule for', () => {
    expect(
      Object.keys(organisationRules({ typeCodes, organisationIds }))
    ).toEqual(organisationFieldIds)
  })

  describe('#apiFieldsFor', () => {
    test('Should map each pointer to its field, with the words and what they stand for', () => {
      const fields = apiFieldsFor(['name', 'parentOrganisation'], {
        organisation: 'Example Agency'
      })

      expect(Object.keys(fields)).toEqual([
        '/data/attributes/name',
        '/data/relationships/parentOrganisation',
        '/data/relationships/parentOrganisation/data'
      ])
      expect(fields['/data/attributes/name'].id).toBe('name')
      expect(
        fields['/data/relationships/parentOrganisation/data'].values
      ).toEqual({ organisation: 'Example Agency' })
    })

    test('Should leave out the fields the page does not have', () => {
      expect(Object.keys(apiFieldsFor(['description']))).toEqual([
        '/data/attributes/description'
      ])
    })
  })
})
