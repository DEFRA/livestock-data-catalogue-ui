const deliveryGroupType = 'deliveryGroups'
const organisationType = 'organisations'

export function createDocument(values) {
  return {
    data: {
      type: deliveryGroupType,
      attributes: {
        name: values.name,
        ...(values.description === ''
          ? {}
          : { description: values.description })
      },
      relationships: {
        organisation: {
          data: { type: organisationType, id: values.organisation }
        }
      }
    }
  }
}

export function changeDocument(id, fieldId, value) {
  return {
    data: {
      type: deliveryGroupType,
      id,
      attributes: { [fieldId]: value === '' ? null : value }
    }
  }
}

export function readDeliveryGroup(resource) {
  const { attributes, relationships } = resource

  return {
    name: attributes.name,
    organisation: relationships.organisation.data.id,
    description: attributes.description ?? ''
  }
}
