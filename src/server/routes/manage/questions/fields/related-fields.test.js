import { clearReferenceDataCache } from '#/server/common/helpers/catalogue-api/reference-data.js'
import { checkForm } from '#/server/common/helpers/forms/form-checks.js'
import { addressField, addressKinds } from './address-field.js'
import { loadChoicesFor } from './field-kinds.js'
import { searchedField } from './searched-field.js'

/**
 * The kinds of question the related resource pages added (UI-PAGES.md section
 * 5.9): an address that must be `https`, radios of what a search found, and a
 * relationship type shown as its name alone.
 */

function check(kind, field, payload, choices) {
  return checkForm(
    { [field.id]: kind.rule(field, choices) },
    { [field.id]: kind.read(field, payload) },
    [field.id]
  )
}

const target = {
  type: 'address',
  addressKind: addressKinds.https,
  id: 'targetResourceIdentifier',
  member: 'targetResourceIdentifier',
  isRequired: true,
  hasSpellcheck: false,
  messages: {
    REQUIRED: 'Enter the web address',
    INVALID_URI: 'Enter a web address in the correct format',
    TOO_LONG: 'Web address must be 2,048 characters or fewer'
  }
}

describe('The https address kind (UI-PAGES.md section 5.9, BQ20)', () => {
  test.each([
    ['an https address', 'https://www.example.gov.uk/reports'],
    [
      'an https address with a port, a query and a fragment',
      'https://a.example.gov.uk:8443/r?x=1#top'
    ],
    [
      'an address with spaces around it, which are removed',
      '  https://a.example.gov.uk  '
    ]
  ])('Should accept %s', (_name, answer) => {
    const { values, formErrors } = check(addressField, target, {
      targetResourceIdentifier: answer
    })

    expect(formErrors).toBeNull()
    expect(values.targetResourceIdentifier).toBe(answer.trim())
  })

  test.each([
    [
      'an http address',
      'http://a.example.gov.uk',
      'Enter a web address in the correct format'
    ],
    [
      'a broker address',
      'amqps://broker.example.gov.uk',
      'Enter a web address in the correct format'
    ],
    ['an identifier', 'DA11112', 'Enter a web address in the correct format'],
    [
      'an address with a space in it',
      'https://a.example.gov.uk/a b',
      'Enter a web address in the correct format'
    ],
    ['no address', '', 'Enter the web address'],
    [
      'too long an address',
      `https://a.example.gov.uk/${'a'.repeat(2048)}`,
      'Web address must be 2,048 characters or fewer'
    ]
  ])('Should refuse %s', (_name, answer, message) => {
    const { formErrors } = check(addressField, target, {
      targetResourceIdentifier: answer
    })

    expect(formErrors.fieldErrors.targetResourceIdentifier.text).toBe(message)
  })
})

describe('The searched kind (UI-PAGES.md section 5.9, UD14)', () => {
  const field = {
    type: 'searched',
    id: 'targetResourceIdentifier',
    member: 'targetResourceIdentifier',
    isRequired: true,
    messages: { REQUIRED: 'Select the data asset' }
  }
  const choices = [
    { value: 'DA11112', text: 'Example', hint: 'DA11112' },
    { value: 'DA11113', text: 'Another', hint: 'DA11113' }
  ]

  test('Should accept only what the search offered, as the same message as no answer', () => {
    expect(
      check(
        searchedField,
        field,
        { targetResourceIdentifier: 'DA11113' },
        choices
      ).formErrors
    ).toBeNull()
    for (const answer of ['', 'DA99999']) {
      expect(
        check(
          searchedField,
          field,
          { targetResourceIdentifier: answer },
          choices
        ).formErrors.fieldErrors.targetResourceIdentifier.text
      ).toBe('Select the data asset')
    }
  })

  test('Should send the choice as the text of an attribute, never as a link to a record', () => {
    expect(searchedField.document(field, 'DA11112')).toEqual({
      attributes: { targetResourceIdentifier: 'DA11112' }
    })
    expect(searchedField.pointers(field)).toEqual([
      '/data/attributes/targetResourceIdentifier'
    ])
  })

  test('Should draw radios of what the search found, with the identifier as the hint, and nothing chosen', () => {
    const view = searchedField.view(field, {
      values: {},
      fieldErrors: {},
      isPageHeading: false,
      choices
    })

    expect(view.macro).toBe('radios')
    expect(
      view.params.items.map(({ value, text, hint, checked }) => [
        value,
        text,
        hint.text,
        checked
      ])
    ).toEqual([
      ['DA11112', 'Example', 'DA11112', false],
      ['DA11113', 'Another', 'DA11113', false]
    ])
  })

  test('Should not be read with the other lists, because the page runs the search', async () => {
    const client = { get: vi.fn() }

    expect(await loadChoicesFor(client, [field])).toEqual({})
    expect(client.get).not.toHaveBeenCalled()
  })
})

describe('The relationship types (UI-PAGES.md section 5.9)', () => {
  beforeEach(() => {
    clearReferenceDataCache()
  })

  test('Should be offered by name alone, because a description only repeats it', async () => {
    const client = {
      get: vi.fn(async () => ({
        body: {
          data: [
            {
              type: 'relationshipTypes',
              id: 'DERIVED_FROM',
              attributes: {
                code: 'DERIVED_FROM',
                name: 'Derived from',
                description: 'Derived from the target'
              }
            }
          ]
        },
        cacheControl: 'public, max-age=300'
      }))
    }

    const { relationshipType } = await loadChoicesFor(client, [
      { id: 'relationshipType', type: 'radios', list: 'relationshipTypes' }
    ])

    expect(relationshipType).toEqual([
      { value: 'DERIVED_FROM', text: 'Derived from' }
    ])
  })
})
