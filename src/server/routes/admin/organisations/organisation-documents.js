import { noParent } from './organisation-fields.js'

/**
 * The JSON:API documents the organisation pages send, and how a page reads
 * the organisation the API sends back (UI-PAGES.md section 6.2).
 */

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

/**
 * The document that creates an organisation. An optional answer left blank is
 * left out. No parent is a parent of nothing.
 * @param {Record<string, string>} values - the answers, checked and trimmed
 */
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

/**
 * The document that changes one field of an organisation. A blank optional
 * answer is `null`, which removes it: the name and the type can't be blank,
 * because the page asks for them. Choosing no parent removes the parent.
 * @param {string} id - the organisation's ID
 * @param {string} fieldId - the field, such as `abbreviatedName`
 * @param {string} value - the answer, checked and trimmed
 */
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

/**
 * An organisation as the pages use it: every answer as the form would hold
 * it, so a field the organisation doesn't have is blank and no parent is
 * `none`.
 * @param {object} resource - an organisation from the API
 * @returns {Record<string, string>}
 */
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
