/**
 * Reads JSON:API documents: resources, the records included with them, and
 * errors. The functions take documents the client has already checked against
 * a schema, so they read members without guarding against every shape.
 */

const keySeparator = ':'

function keyOf(type, id) {
  return `${type}${keySeparator}${id}`
}

/**
 * The records included with a document, by type and ID.
 * @param {{ included?: object[] }} document
 * @returns {Map<string, object>}
 */
export function indexIncluded(document) {
  return new Map(
    (document.included ?? []).map((record) => [
      keyOf(record.type, record.id),
      record
    ])
  )
}

/**
 * A resource as a plain record: its ID and type, its attributes, and its meta
 * and links. An attribute can't replace the ID or the type.
 * @param {object} resource
 * @returns {object}
 */
export function readResource(resource) {
  return {
    ...resource.attributes,
    id: resource.id,
    type: resource.type,
    meta: resource.meta ?? {},
    links: resource.links ?? {}
  }
}

function linkageOf(resource, name) {
  return resource.relationships?.[name]?.data ?? null
}

function includedRecord(linkage, included) {
  const record = included.get(keyOf(linkage.type, linkage.id))
  return record ? readResource(record) : null
}

/**
 * The record a to-one relationship points to, if it is included, or `null`
 * when the relationship is empty or its record isn't included.
 * @param {object} resource
 * @param {string} name - the relationship's name, such as organisation
 * @param {Map<string, object>} included - from indexIncluded
 * @returns {object|null}
 */
export function relatedOne(resource, name, included) {
  const linkage = linkageOf(resource, name)
  return linkage && !Array.isArray(linkage)
    ? includedRecord(linkage, included)
    : null
}

/**
 * The ID a to-one relationship points to, whether or not its record is
 * included, such as a reference value's code.
 * @param {object} resource
 * @param {string} name - the relationship's name, such as dataAssetType
 * @returns {string|null} null when the relationship is empty or to-many
 */
export function relatedId(resource, name) {
  const linkage = linkageOf(resource, name)
  return linkage && !Array.isArray(linkage) ? linkage.id : null
}

/**
 * The IDs a to-many relationship points to, in order, whether or not their
 * records are included, such as the codes of a data asset's categories.
 * @param {object} resource
 * @param {string} name - the relationship's name, such as categories
 * @returns {string[]} empty when the relationship is empty or to-one
 */
export function relatedIds(resource, name) {
  const linkage = linkageOf(resource, name)
  return Array.isArray(linkage) ? linkage.map(({ id }) => id) : []
}

/**
 * The included resource a to-one relationship points to, as the API sent it,
 * with its own relationships, for a page that reads more than its attributes.
 * @param {object} resource
 * @param {string} name
 * @param {Map<string, object>} included - from indexIncluded
 * @returns {object|null} null when the relationship is empty or its record is
 * not included
 */
export function relatedResource(resource, name, included) {
  const linkage = linkageOf(resource, name)
  return linkage && !Array.isArray(linkage)
    ? (included.get(keyOf(linkage.type, linkage.id)) ?? null)
    : null
}

/**
 * The included resources a to-many relationship points to, as the API sent
 * them, in the relationship's order.
 * @param {object} resource
 * @param {string} name
 * @param {Map<string, object>} included - from indexIncluded
 * @returns {object[]}
 */
export function relatedResources(resource, name, included) {
  const linkage = linkageOf(resource, name)
  return Array.isArray(linkage)
    ? linkage
        .map((entry) => included.get(keyOf(entry.type, entry.id)))
        .filter((record) => record !== undefined)
    : []
}

/**
 * The records a to-many relationship points to that are included, in the
 * relationship's order.
 * @param {object} resource
 * @param {string} name - the relationship's name, such as keywords
 * @param {Map<string, object>} included - from indexIncluded
 * @returns {object[]}
 */
export function relatedMany(resource, name, included) {
  const linkage = linkageOf(resource, name)
  if (!Array.isArray(linkage)) {
    return []
  }

  return linkage
    .map((entry) => includedRecord(entry, included))
    .filter((record) => record !== null)
}

/**
 * The errors of a failed response, as the UI keeps them: the code, the
 * member or parameter at fault, and the meta the pages use. The API's `title`
 * and `detail` are left out, because they can hold what a user typed.
 * @param {{ errors: object[] }} document - checked against errorDocument
 * @returns {{ code: string, status: string, pointer?: string, parameter?: string, member?: string, dataAssetIdentifiers?: string[], otherDataAssetCount?: number }[]}
 */
export function readErrors(document) {
  return document.errors
    .filter((error) => typeof error.code === 'string')
    .map((error) => ({
      code: error.code,
      status: error.status,
      ...(error.source?.pointer ? { pointer: error.source.pointer } : {}),
      ...(error.source?.parameter ? { parameter: error.source.parameter } : {}),
      ...(error.meta?.member ? { member: error.meta.member } : {}),
      ...(error.meta?.dataAssetIdentifiers
        ? { dataAssetIdentifiers: error.meta.dataAssetIdentifiers }
        : {}),
      ...(error.meta?.otherDataAssetCount === undefined
        ? {}
        : { otherDataAssetCount: error.meta.otherDataAssetCount })
    }))
}
