import {
  changeDocument,
  createDocument,
  readDeliveryGroup
} from './delivery-group-documents.js'

const organisationId = '00000000-0000-4000-8000-000000000001'
const deliveryGroupId = '00000000-0000-4000-8000-000000000101'

describe('#createDocument', () => {
  test('Should send the name and description, with the organisation as a relationship', () => {
    expect(
      createDocument({
        name: 'Example Delivery Group',
        organisation: organisationId,
        description: 'A made-up delivery group'
      })
    ).toEqual({
      data: {
        type: 'deliveryGroups',
        attributes: {
          name: 'Example Delivery Group',
          description: 'A made-up delivery group'
        },
        relationships: {
          organisation: { data: { type: 'organisations', id: organisationId } }
        }
      }
    })
  })

  test('Should leave out a blank description', () => {
    expect(
      createDocument({
        name: 'Example Delivery Group',
        organisation: organisationId,
        description: ''
      }).data.attributes
    ).toEqual({ name: 'Example Delivery Group' })
  })
})

describe('#changeDocument', () => {
  test('Should send only the one attribute, never the organisation', () => {
    expect(changeDocument(deliveryGroupId, 'name', 'New name')).toEqual({
      data: {
        type: 'deliveryGroups',
        id: deliveryGroupId,
        attributes: { name: 'New name' }
      }
    })
  })

  test('Should remove a description left blank with null', () => {
    expect(
      changeDocument(deliveryGroupId, 'description', '').data.attributes
    ).toEqual({ description: null })
  })
})

describe('#readDeliveryGroup', () => {
  test('Should read every answer as the form holds it', () => {
    expect(
      readDeliveryGroup({
        attributes: { name: 'Example Delivery Group', description: 'About it' },
        relationships: {
          organisation: { data: { type: 'organisations', id: organisationId } }
        }
      })
    ).toEqual({
      name: 'Example Delivery Group',
      organisation: organisationId,
      description: 'About it'
    })
  })

  test('Should read a missing description as blank', () => {
    expect(
      readDeliveryGroup({
        attributes: { name: 'Example Delivery Group' },
        relationships: {
          organisation: { data: { type: 'organisations', id: organisationId } }
        }
      }).description
    ).toBe('')
  })
})
