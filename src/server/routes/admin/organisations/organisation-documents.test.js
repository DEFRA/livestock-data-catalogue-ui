import {
  changeDocument,
  createDocument,
  readOrganisation
} from './organisation-documents.js'

const id = '00000000-0000-4000-8000-000000000001'
const parentId = '00000000-0000-4000-8000-000000000002'

const answers = {
  name: 'Example Agency',
  abbreviatedName: 'EA',
  organisationType: 'EXECUTIVE_AGENCY',
  parentOrganisation: parentId,
  websiteReference: 'https://www.example.gov.uk',
  description: 'A made-up agency'
}

describe('#createDocument', () => {
  test('Should send every answer, with the type and parent as relationships', () => {
    expect(createDocument(answers)).toEqual({
      data: {
        type: 'organisations',
        attributes: {
          name: 'Example Agency',
          abbreviatedName: 'EA',
          websiteReference: 'https://www.example.gov.uk',
          description: 'A made-up agency'
        },
        relationships: {
          organisationType: {
            data: { type: 'organisationTypes', id: 'EXECUTIVE_AGENCY' }
          },
          parentOrganisation: { data: { type: 'organisations', id: parentId } }
        }
      }
    })
  })

  test('Should leave out blank optional answers and "no parent"', () => {
    const document = createDocument({
      ...answers,
      abbreviatedName: '',
      websiteReference: '',
      description: '',
      parentOrganisation: 'none'
    })

    expect(document.data.attributes).toEqual({ name: 'Example Agency' })
    expect(Object.keys(document.data.relationships)).toEqual([
      'organisationType'
    ])
  })
})

describe('#changeDocument', () => {
  test('Should send only the one attribute, and remove an optional one left blank with null', () => {
    expect(changeDocument(id, 'name', 'New name').data).toEqual({
      type: 'organisations',
      id,
      attributes: { name: 'New name' }
    })
    expect(changeDocument(id, 'description', '').data.attributes).toEqual({
      description: null
    })
  })

  test('Should send the type, the parent and "no parent" as relationships', () => {
    expect(
      changeDocument(id, 'organisationType', 'EXECUTIVE_AGENCY').data
        .relationships
    ).toEqual({
      organisationType: {
        data: { type: 'organisationTypes', id: 'EXECUTIVE_AGENCY' }
      }
    })
    expect(
      changeDocument(id, 'parentOrganisation', parentId).data.relationships
    ).toEqual({
      parentOrganisation: { data: { type: 'organisations', id: parentId } }
    })
    expect(
      changeDocument(id, 'parentOrganisation', 'none').data.relationships
    ).toEqual({ parentOrganisation: { data: null } })
  })
})

describe('#readOrganisation', () => {
  test('Should read every answer as the form holds it', () => {
    expect(
      readOrganisation({
        attributes: {
          name: 'Example Agency',
          abbreviatedName: 'EA',
          websiteReference: 'https://www.example.gov.uk',
          description: 'A made-up agency'
        },
        relationships: {
          organisationType: {
            data: { type: 'organisationTypes', id: 'EXECUTIVE_AGENCY' }
          },
          parentOrganisation: { data: { type: 'organisations', id: parentId } }
        }
      })
    ).toEqual(answers)
  })

  test('Should read what is missing as blank, and no parent as "none"', () => {
    expect(
      readOrganisation({
        attributes: { name: 'Example Agency' },
        relationships: {
          organisationType: {
            data: { type: 'organisationTypes', id: 'EXECUTIVE_AGENCY' }
          },
          parentOrganisation: { data: null }
        }
      })
    ).toEqual({
      name: 'Example Agency',
      abbreviatedName: '',
      organisationType: 'EXECUTIVE_AGENCY',
      parentOrganisation: 'none',
      websiteReference: '',
      description: ''
    })
  })

  test('Should read an organisation with no parent relationship as having none', () => {
    expect(
      readOrganisation({
        attributes: { name: 'Example Agency' },
        relationships: {
          organisationType: {
            data: { type: 'organisationTypes', id: 'EXECUTIVE_AGENCY' }
          }
        }
      }).parentOrganisation
    ).toBe('none')
  })
})
