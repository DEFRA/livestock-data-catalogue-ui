import { config } from '#/config/config.js'
import { listAll } from './list-all.js'
import { createSharedCache } from './shared-cache.js'

/**
 * The names of every organisation and delivery group, kept in each
 * instance's memory for the reference data cache time and shared by every
 * user (UD11, UD24), beside the reference lists. They are paged lists that the
 * API doesn't keep as reference lists, and every catalogue user may read them.
 * A name is not personal data. Not kept in Redis (see reference-data.js).
 */

// Only these paths are kept, so the cache can never hold more than 2 lists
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

/**
 * The names of every record in a paged list, by ID, read to the end of its
 * pages. Users who ask when it isn't kept share one fetch, and a user who
 * shared a failed fetch asks again with their own token (see shared-cache.js).
 * @param {ReturnType<import('./client.js').createCatalogueApiClient>} client
 * @param {string} path - /v1/organisations or /v1/delivery-groups
 * @returns {Promise<Map<string, string>>} a copy, so no caller can change what
 * every user shares
 */
export async function getRecordNames(client, path) {
  if (!keptPaths.has(path)) {
    throw new TypeError(`${String(path)} is not a list of names that is kept`)
  }

  return new Map(await cache.get(path, () => loadNames(client, path)))
}

/**
 * Drops a list from this instance's cache, for after an administrator adds or
 * changes an organisation or delivery group (U11, U22). Other instances show
 * the change within the cache time.
 * @param {string} path
 */
export function dropRecordNames(path) {
  cache.drop(path)
}

/**
 * Empties the cache. For tests.
 */
export function clearRecordNamesCache() {
  cache.clear()
}
