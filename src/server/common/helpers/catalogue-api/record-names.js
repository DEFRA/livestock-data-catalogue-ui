import { config } from '#/config/config.js'
import { listAll } from './list-all.js'
import { createSharedCache } from './shared-cache.js'

const keptPaths = new Set(['/v1/organisations', '/v1/delivery-groups'])
const cache = createSharedCache()

function isName(name) {
  return typeof name === 'string'
}

async function loadNames(client, path) {
  const { data } = await listAll(client, path)

  return {
    value: new Map(
      data
        .filter(({ attributes }) => isName(attributes?.name))
        .map(({ id, attributes }) => [id, attributes.name])
    ),
    seconds: config.get('referenceData.cacheSeconds')
  }
}

export async function getRecordNames(client, path) {
  if (!keptPaths.has(path)) {
    throw new TypeError(`${String(path)} is not a list of names that is kept`)
  }

  return new Map(await cache.get(path, () => loadNames(client, path)))
}

export function dropRecordNames(path) {
  cache.drop(path)
}

export function clearRecordNamesCache() {
  cache.clear()
}
