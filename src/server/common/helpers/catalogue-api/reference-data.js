import { config } from '#/config/config.js'
import { readResource } from './json-api.js'
import { clearRecordNamesCache } from './record-names.js'
import { referenceListDocument } from './response-schemas.js'
import { createSharedCache } from './shared-cache.js'

/**
 * The 16 reference lists, kept for 5 minutes in each instance's memory and
 * shared by every user (UD11), as the API's `Cache-Control: public,
 * max-age=300` allows. Not in Redis, because CDP frontends use Redis for
 * short-lived session state only. The lists hold no personal data.
 */

export const referenceLists = Object.freeze({
  organisationTypes: '/v1/organisation-types',
  dataAssetTypes: '/v1/data-asset-types',
  domains: '/v1/domains',
  dataAssetLifecycleStates: '/v1/data-asset-lifecycle-states',
  publicationStates: '/v1/publication-states',
  categories: '/v1/categories',
  jurisdictions: '/v1/jurisdictions',
  dataAssetGovernanceRoles: '/v1/data-asset-governance-roles',
  distributionTypes: '/v1/distribution-types',
  accessMethods: '/v1/access-methods',
  distributionFormats: '/v1/distribution-formats',
  authenticationMethods: '/v1/authentication-methods',
  licences: '/v1/licences',
  updateFrequencies: '/v1/update-frequencies',
  relationshipTypes: '/v1/relationship-types',
  securityClassifications: '/v1/security-classifications'
})

const maxAgePrefix = 'max-age='

// One entry for each list, so the cache can never hold more than 16 lists
const cache = createSharedCache()

/**
 * How long the API says a list may be kept, in seconds. Only a `public`
 * response with a `max-age` is kept at all.
 * @param {string|null} cacheControl
 * @returns {number} 0 when the list must not be kept
 */
function maxAgeSeconds(cacheControl) {
  const directives = (cacheControl ?? '')
    .toLowerCase()
    .split(',')
    .map((directive) => directive.trim())
  if (!directives.includes('public')) {
    return 0
  }

  const maxAge = directives.find((directive) =>
    directive.startsWith(maxAgePrefix)
  )
  const seconds = Number.parseInt(maxAge?.slice(maxAgePrefix.length), 10)
  return Number.isInteger(seconds) && seconds > 0 ? seconds : 0
}

function readValues(body) {
  return Object.freeze(
    body.data.map((resource) => Object.freeze(readResource(resource)))
  )
}

function assertReferenceList(name) {
  if (!Object.hasOwn(referenceLists, name)) {
    throw new TypeError(`${String(name)} is not a reference list`)
  }
}

async function fetchList(client, name) {
  const { body, cacheControl } = await client.get(referenceLists[name], {
    schema: referenceListDocument
  })

  return {
    value: readValues(body),
    seconds: Math.min(
      config.get('referenceData.cacheSeconds'),
      maxAgeSeconds(cacheControl)
    )
  }
}

/**
 * A reference list: each value with its `id` (its code), `name` and the other
 * attributes. The same frozen list is given to every caller.
 *
 * Users who ask for a list that isn't kept share one fetch, so a cold start or
 * an expiry makes one call, not one for each user (see shared-cache.js).
 * @param {ReturnType<import('./client.js').createCatalogueApiClient>} client
 * @param {keyof typeof referenceLists} name - for example domains
 * @returns {Promise<readonly object[]>}
 */
export async function getReferenceList(client, name) {
  assertReferenceList(name)

  return cache.get(name, () => fetchList(client, name))
}

/**
 * A reference list read from the API each time, never from the cache, and not
 * put in it. For the administration pages (UI-PAGES.md section 6.5), so an
 * administrator always sees the latest values, including one another instance
 * has just added. Every other page uses `getReferenceList`.
 * @param {ReturnType<import('./client.js').createCatalogueApiClient>} client
 * @param {keyof typeof referenceLists} name - for example domains
 * @returns {Promise<readonly object[]>}
 */
export async function readReferenceListFresh(client, name) {
  assertReferenceList(name)

  return (await fetchList(client, name)).value
}

/**
 * Drops a list from this instance's cache, for after an administrator adds a
 * value (U23). Other instances show the value within 5 minutes.
 * @param {keyof typeof referenceLists} name
 */
export function dropReferenceList(name) {
  cache.drop(name)
}

/**
 * Empties the cache, including the names of organisations and delivery groups
 * kept beside it. For tests.
 */
export function clearReferenceDataCache() {
  cache.clear()
  clearRecordNamesCache()
}
