import { getRecordNames } from '#/server/common/helpers/catalogue-api/record-names.js'
import { getReferenceList } from '#/server/common/helpers/catalogue-api/reference-data.js'

/**
 * Names for the codes and IDs on a page, because a page shows names, never
 * codes (UI-PAGES.md section 1). A name map is a `Map` from a code or ID to
 * its name.
 */

/**
 * @param {{ id: string, name?: unknown }[]} records
 * @returns {Map<string, string>}
 */
export function nameMap(records) {
  return new Map(
    records
      .filter(({ name }) => typeof name === 'string')
      .map(({ id, name }) => [id, name])
  )
}

/**
 * The names in a reference list (kept for 5 minutes, UD11).
 * @param {ReturnType<import('#/server/common/helpers/catalogue-api/client.js').createCatalogueApiClient>} client
 * @param {keyof typeof import('#/server/common/helpers/catalogue-api/reference-data.js').referenceLists} listName
 * @returns {Promise<Map<string, string>>}
 */
export async function referenceNames(client, listName) {
  return nameMap(await getReferenceList(client, listName))
}

/**
 * The names of every organisation or delivery group, which are paged lists
 * that the API doesn't keep as reference lists (UD24). They are kept in memory
 * for the reference data cache time, shared by every user (UD11).
 * @param {ReturnType<import('#/server/common/helpers/catalogue-api/client.js').createCatalogueApiClient>} client
 * @param {string} path - /v1/organisations or /v1/delivery-groups
 * @returns {Promise<Map<string, string>>}
 */
export function recordNames(client, path) {
  return getRecordNames(client, path)
}
