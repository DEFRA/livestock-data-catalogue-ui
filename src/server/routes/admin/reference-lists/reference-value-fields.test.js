import { checkForm } from '#/server/common/helpers/forms/form-checks.js'
import { pageForSlug } from './reference-list-catalogue.js'
import {
  apiFieldsFor,
  capitaliseCode,
  fieldsFor,
  referenceValueRules
} from './reference-value-fields.js'

const domains = pageForSlug('domains')
const licences = pageForSlug('licences')
const jurisdictions = pageForSlug('jurisdictions')

function check(page, payload) {
  return checkForm(referenceValueRules(page), payload, [
    ...fieldsFor(page).map(({ id }) => id)
  ])
}

describe('#capitaliseCode', () => {
  test.each([
    ['livestock_unit', 'LIVESTOCK_UNIT'],
    ['Livestock-Unit1', 'LIVESTOCK-UNIT1'],
    ['LIVESTOCK', 'LIVESTOCK'],
    ['', '']
  ])('Should turn "%s" into "%s"', (typed, expected) => {
    expect(capitaliseCode(typed)).toBe(expected)
  })

  test.each([
    ['a space', 'live stock', 'LIVE STOCK'],
    ['a symbol', 'live!stock', 'LIVE!STOCK'],
    ['a letter with an accent', 'élevage', 'éLEVAGE'],
    ['a letter that has more than one capital', 'straße', 'STRAßE']
  ])(
    'Should change only the letters a to z, so a code with %s is still refused rather than repaired',
    (_name, typed, expected) => {
      expect(capitaliseCode(typed)).toBe(expected)
    }
  )
})

describe('#fieldsFor', () => {
  test('Should ask the code, the name and the description, in that order', () => {
    expect(fieldsFor(domains).map(({ id }) => id)).toEqual([
      'code',
      'name',
      'description'
    ])
  })

  test('Should ask a licence for no description, and its version and address as optional', () => {
    expect(fieldsFor(licences).map(({ id, label }) => [id, label])).toEqual([
      ['code', 'Code'],
      ['name', 'Name'],
      ['versionNumber', 'Version (optional)'],
      ['reference', 'Address (optional)']
    ])
  })

  test('Should say not to include personal data in the description', () => {
    expect(fieldsFor(domains)[2].hint).toBe(
      'Do not include personal data or anything above OFFICIAL'
    )
  })
})

describe('#referenceValueRules', () => {
  test('Should check every field of the list, and no other', () => {
    expect(Object.keys(referenceValueRules(licences))).toEqual([
      'code',
      'name',
      'versionNumber',
      'reference'
    ])
    expect(Object.keys(referenceValueRules(jurisdictions))).toEqual([
      'code',
      'name',
      'description',
      'reference'
    ])
  })

  test('Should give the code in capitals, trimmed, once it is checked', () => {
    const { values, formErrors } = check(domains, {
      code: ' livestock_unit ',
      name: 'Livestock Unit',
      description: ''
    })

    expect(formErrors).toBeNull()
    expect(values.code).toBe('LIVESTOCK_UNIT')
  })

  test('Should refuse a code that capitals do not make right, with the message in the plan', () => {
    const { formErrors } = check(domains, {
      code: 'live stock',
      name: 'Livestock Unit',
      description: ''
    })

    expect(formErrors.errorSummary).toEqual([
      {
        text: 'Code must be capital letters, numbers, underscores or hyphens',
        href: '#code'
      }
    ])
  })
})

describe('#apiFieldsFor', () => {
  test('Should map each member to its field, with the words', () => {
    const fields = apiFieldsFor(jurisdictions)

    expect(Object.keys(fields)).toEqual([
      '/data/attributes/code',
      '/data/attributes/name',
      '/data/attributes/description',
      '/data/attributes/reference'
    ])
    expect(fields['/data/attributes/reference'].id).toBe('reference')
    expect(fields['/data/attributes/name'].messages.NAME_IN_USE).toBe(
      'A value with this name already exists'
    )
  })
})
