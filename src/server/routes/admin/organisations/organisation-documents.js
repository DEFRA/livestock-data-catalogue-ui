import { noParent } from './organisation-fields.js'

const organisationType = 'organisations'
const organisationTypeValueType = 'organisationTypes'
const textMembers = [
  'name',
  'abbreviatedName',
  'websiteReference',
  'description'
]

function linkTo(type, id) {
  return { data: { type, id } }
}

function parentLink(parentId) {
  return {
    data:
      parentId === noParent ? null : { type: organisationType, id: parentId }
  }
}

export function createDocument(values) {
  const attributes = Object.fromEntries(
    textMembers
      .filter((member) => values[member] !== '')
      .map((member) => [member, values[member]])
  )

  return {
    data: {
      type: organisationType,
      attributes,
      relationships: {
        organisationType: linkTo(
          organisationTypeValueType,
          values.organisationType
        ),
        ...(values.parentOrganisation === noParent
          ? {}
          : { parentOrganisation: parentLink(values.parentOrganisation) })
      }
    }
  }
}

export function changeDocument(id, fieldId, value) {
  const data = { type: organisationType, id }

  if (fieldId === 'organisationType') {
    data.relationships = {
      organisationType: linkTo(organisationTypeValueType, value)
    }
  } else if (fieldId === 'parentOrganisation') {
    data.relationships = { parentOrganisation: parentLink(value) }
  } else {
    data.attributes = { [fieldId]: value === '' ? null : value }
  }

  return { data }
}

export function readOrganisation(resource) {
  const { attributes, relationships } = resource

  return {
    name: attributes.name,
    abbreviatedName: attributes.abbreviatedName ?? '',
    organisationType: relationships.organisationType.data.id,
    parentOrganisation: relationships.parentOrganisation?.data?.id ?? noParent,
    websiteReference: attributes.websiteReference ?? '',
    description: attributes.description ?? ''
  }
}
