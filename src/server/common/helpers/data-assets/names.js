import { getRecordNames } from '#/server/common/helpers/catalogue-api/record-names.js'
import { getReferenceList } from '#/server/common/helpers/catalogue-api/reference-data.js'

export function nameMap(records) {
  return new Map(
    records
      .filter(({ name }) => typeof name === 'string')
      .map(({ id, name }) => [id, name])
  )
}

export async function referenceNames(client, listName) {
  return nameMap(await getReferenceList(client, listName))
}

export function recordNames(client, path) {
  return getRecordNames(client, path)
}
