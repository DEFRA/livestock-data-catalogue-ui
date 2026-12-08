import { checkForm } from '#/server/common/helpers/forms/form-checks.js'
import {
  apiFieldsFor,
  changeableFields,
  deliveryGroupFieldIds,
  deliveryGroupFields,
  deliveryGroupRules
} from './delivery-group-fields.js'

const organisationIds = ['00000000-0000-4000-8000-000000000001']

describe('Delivery group fields', () => {
  test('Should ask the questions in the order of UI-PAGES.md, by the API member names', () => {
    expect(deliveryGroupFieldIds).toEqual([
      'name',
      'organisation',
      'description'
    ])
  })

  test('Should let only the name and the description change, because the organisation never does', () => {
    expect(changeableFields.map(({ id }) => id)).toEqual([
      'name',
      'description'
    ])
    expect(changeableFields.map(({ slug }) => slug)).toEqual([
      'name',
      'description'
    ])
  })

  test('Should say not to include personal data in the description', () => {
    const description = deliveryGroupFields.find(
      ({ id }) => id === 'description'
    )

    expect(description.hint).toBe(
      'Do not include personal data or anything above OFFICIAL'
    )
  })

  test('Should check every answer the form has a rule for', () => {
    expect(Object.keys(deliveryGroupRules(organisationIds))).toEqual(
      deliveryGroupFieldIds
    )
  })

  test('Should refuse an organisation that was not offered, and accept one that was', () => {
    const rules = deliveryGroupRules(organisationIds)
    const check = (organisation) =>
      checkForm({ organisation: rules.organisation }, { organisation }, [
        'organisation'
      ]).formErrors

    expect(check(organisationIds[0])).toBeNull()
    expect(check('00000000-0000-4000-8000-000000000999').errorSummary).toEqual([
      { text: 'Select the organisation', href: '#organisation' }
    ])
  })

  describe('#apiFieldsFor', () => {
    test('Should map each pointer to its field, with the words', () => {
      const fields = apiFieldsFor(['name', 'organisation'])

      expect(Object.keys(fields)).toEqual([
        '/data/attributes/name',
        '/data/relationships/organisation',
        '/data/relationships/organisation/data'
      ])
      expect(fields['/data/attributes/name'].id).toBe('name')
      expect(fields['/data/attributes/name'].messages.NAME_IN_USE).toBe(
        'A delivery group with this name already exists'
      )
      expect(
        fields['/data/relationships/organisation'].messages.UNKNOWN_ORGANISATION
      ).toBe('Select the organisation')
    })

    test('Should leave out the fields the page does not have', () => {
      expect(Object.keys(apiFieldsFor(['description']))).toEqual([
        '/data/attributes/description'
      ])
    })
  })
})
