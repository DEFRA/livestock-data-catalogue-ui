const keySeparator = ':'

function keyOf(type, id) {
  return `${type}${keySeparator}${id}`
}

export function indexIncluded(document) {
  return new Map(
    (document.included ?? []).map((record) => [
      keyOf(record.type, record.id),
      record
    ])
  )
}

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

export function relatedOne(resource, name, included) {
  const linkage = linkageOf(resource, name)
  return linkage && !Array.isArray(linkage)
    ? includedRecord(linkage, included)
    : null
}

export function relatedId(resource, name) {
  const linkage = linkageOf(resource, name)
  return linkage && !Array.isArray(linkage) ? linkage.id : null
}

export function relatedIds(resource, name) {
  const linkage = linkageOf(resource, name)
  return Array.isArray(linkage) ? linkage.map(({ id }) => id) : []
}

export function relatedResource(resource, name, included) {
  const linkage = linkageOf(resource, name)
  return linkage && !Array.isArray(linkage)
    ? (included.get(keyOf(linkage.type, linkage.id)) ?? null)
    : null
}

export function relatedResources(resource, name, included) {
  const linkage = linkageOf(resource, name)
  return Array.isArray(linkage)
    ? linkage
        .map((entry) => included.get(keyOf(entry.type, entry.id)))
        .filter((record) => record !== undefined)
    : []
}

export function relatedMany(resource, name, included) {
  const linkage = linkageOf(resource, name)
  if (!Array.isArray(linkage)) {
    return []
  }

  return linkage
    .map((entry) => includedRecord(entry, included))
    .filter((record) => record !== null)
}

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
