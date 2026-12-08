import { pageForSlug } from './reference-list-catalogue.js'
import { createDocument } from './reference-value-documents.js'

describe('#createDocument', () => {
  test('Should send the code, the name and the description, with the list as its type', () => {
    expect(
      createDocument(pageForSlug('domains'), {
        code: 'LIVESTOCK_UNIT',
        name: 'Livestock Unit',
        description: 'A made-up value'
      })
    ).toEqual({
      data: {
        type: 'domains',
        attributes: {
          code: 'LIVESTOCK_UNIT',
          name: 'Livestock Unit',
          description: 'A made-up value'
        }
      }
    })
  })

  test('Should leave out every optional answer left blank', () => {
    expect(
      createDocument(pageForSlug('categories'), {
        code: 'MOVEMENT',
        name: 'Movement',
        description: '',
        vocabularyReference: ''
      }).data.attributes
    ).toEqual({ code: 'MOVEMENT', name: 'Movement' })
  })

  test('Should send the extra members of the list, and no description for a licence', () => {
    expect(
      createDocument(pageForSlug('licences'), {
        code: 'OGL',
        name: 'Open Government Licence',
        description: 'Never sent',
        versionNumber: '3.0',
        reference: 'https://www.example.gov.uk/licence'
      })
    ).toEqual({
      data: {
        type: 'licences',
        attributes: {
          code: 'OGL',
          name: 'Open Government Licence',
          versionNumber: '3.0',
          reference: 'https://www.example.gov.uk/licence'
        }
      }
    })
  })
})
