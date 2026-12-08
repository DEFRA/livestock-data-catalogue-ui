const deliveryGroupType = 'deliveryGroups'
const organisationType = 'organisations'

/**
 * The JSON:API documents the delivery group pages send, and how a page reads
 * the delivery group the API sends back (UI-PAGES.md section 6.3).
 */

/**
 * The document that creates a delivery group, in its organisation. A
 * description left blank is left out.
 * @param {Record<string, string>} values - the answers, checked and trimmed
 */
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

/**
 * The document that changes the name or the description of a delivery group. A
 * blank description is `null`, which removes it: the name can't be blank,
 * because the page asks for it. The organisation is never sent, because it
 * never changes.
 * @param {string} id - the delivery group's ID
 * @param {string} fieldId - `name` or `description`
 * @param {string} value - the answer, checked and trimmed
 */
export function changeDocument(id, fieldId, value) {
  return {
    data: {
      type: deliveryGroupType,
      id,
      attributes: { [fieldId]: value === '' ? null : value }
    }
  }
}

/**
 * A delivery group as the pages use it: every answer as the form would hold
 * it, so a description it doesn't have is blank.
 * @param {object} resource - a delivery group from the API
 * @returns {Record<string, string>}
 */
export function readDeliveryGroup(resource) {
  const { attributes, relationships } = resource

  return {
    name: attributes.name,
    organisation: relationships.organisation.data.id,
    description: attributes.description ?? ''
  }
}
