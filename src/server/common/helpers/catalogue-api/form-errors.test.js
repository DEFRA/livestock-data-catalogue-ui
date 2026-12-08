import { CatalogueApiError, errorFromResponse, errorKinds } from './errors.js'
import { formErrorsFrom } from './form-errors.js'

const titlePointer = '/data/attributes/titleName'
const fields = {
  [titlePointer]: {
    id: 'title-name',
    messages: {
      REQUIRED: 'Enter a title',
      TITLE_NAME_IN_USE: 'A data asset with this title already exists'
    },
    values: { field: 'Title', limit: 200 }
  },
  '/data/attributes/description': { id: 'description' },
  '/data/relationships/organisation': {
    id: 'organisation',
    messages: {
      UNKNOWN_CODE: 'Select the organisation that owns the data asset'
    }
  },
  'page[size]': { id: 'size' }
}

function errorWith(status, ...apiErrors) {
  return errorFromResponse(status, 'POST', apiErrors)
}

describe('#formErrorsFrom', () => {
  test("Should use the page's words for a code on a field, and link the summary to the field", () => {
    const result = formErrorsFrom(
      errorWith(400, { code: 'REQUIRED', pointer: titlePointer }),
      fields
    )

    expect(result).toEqual({
      errorSummary: [{ text: 'Enter a title', href: '#title-name' }],
      fieldErrors: { 'title-name': { text: 'Enter a title' } }
    })
  })

  test('Should make a 404 with a field code a field error, not Page not found (UD7)', () => {
    const result = formErrorsFrom(
      errorWith(404, {
        code: 'UNKNOWN_CODE',
        pointer: '/data/relationships/organisation'
      }),
      fields
    )

    expect(result.fieldErrors.organisation.text).toBe(
      'Select the organisation that owns the data asset'
    )
  })

  test("Should fill the table's words from the field's values", () => {
    const result = formErrorsFrom(
      errorWith(400, { code: 'TOO_LONG', pointer: titlePointer }),
      fields
    )

    expect(result.fieldErrors['title-name'].text).toBe(
      'Title must be 200 characters or fewer'
    )
  })

  test('Should use the words that do not depend on the page', () => {
    const result = formErrorsFrom(
      errorWith(400, {
        code: 'INVALID_FORMAT',
        pointer: '/data/attributes/description'
      }),
      fields
    )

    expect(result.fieldErrors.description.text).toBe(
      'Code must be capital letters, numbers, underscores or hyphens'
    )
  })

  test('Should read a query parameter by its name', () => {
    const result = formErrorsFrom(
      errorWith(400, {
        code: 'SEARCH_TERMS_TOO_LONG',
        parameter: 'page[size]'
      }),
      fields
    )

    expect(result.errorSummary).toEqual([
      { text: 'Search terms must be 100 characters or fewer', href: '#size' }
    ])
  })

  test('Should show every field once, with the first error for it', () => {
    const result = formErrorsFrom(
      errorWith(
        400,
        { code: 'REQUIRED', pointer: titlePointer },
        { code: 'TITLE_NAME_IN_USE', pointer: titlePointer },
        { code: 'REQUIRED', pointer: '/data/attributes/description' }
      ),
      {
        ...fields,
        '/data/attributes/description': {
          id: 'description',
          messages: { REQUIRED: 'Enter a description' }
        }
      }
    )

    expect(result.errorSummary).toEqual([
      { text: 'Enter a title', href: '#title-name' },
      { text: 'Enter a description', href: '#description' }
    ])
  })

  test.each([
    ['something that is not an API error', new Error('fake')],
    [
      'an API error with no errors',
      new CatalogueApiError({ kind: errorKinds.field, code: 'REQUIRED' })
    ],
    [
      'a field the page does not have',
      errorWith(400, { code: 'REQUIRED', pointer: '/data/attributes/other' })
    ],
    ['an error with no member at fault', errorWith(400, { code: 'REQUIRED' })],
    [
      'a code with no words anywhere',
      errorWith(400, {
        code: 'REQUIRED',
        pointer: '/data/attributes/description'
      })
    ],
    [
      'a code that is not a field code',
      errorWith(400, { code: 'UNKNOWN_MEMBER', pointer: titlePointer })
    ],
    [
      'a code the UI does not know',
      errorWith(400, { code: 'A_NEW_CODE', pointer: titlePointer })
    ],
    [
      'words with a placeholder nothing fills in',
      errorWith(409, {
        code: 'PERSON_ALREADY_REGISTERED',
        pointer: titlePointer
      })
    ],
    [
      'one error the page can show and one it cannot',
      errorWith(
        400,
        { code: 'REQUIRED', pointer: titlePointer },
        { code: 'REQUIRED', pointer: '/data/attributes/other' }
      )
    ],
    [
      'a member named like a built-in property',
      errorWith(400, { code: 'REQUIRED', pointer: 'constructor' })
    ]
  ])(
    'Should give null for %s, so the page shows the problem page',
    (_scenario, error) => {
      expect(formErrorsFrom(error, fields)).toBeNull()
    }
  )
})
