import { config } from '#/config/config.js'
import { readResource } from './json-api.js'
import { referenceListDocument } from './response-schemas.js'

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

const millisecondsInSecond = 1000
const maxAgePrefix = 'max-age='

// One entry for each list, so the cache can never hold more than 16 lists
const cache = new Map()
// The fetch each list has under way, so users who arrive together share it
const inFlight = new Map()
// Goes up whenever a list is dropped, so a fetch that started before the drop
// can't put its out-of-date list back
let generation = 0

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

async function fetchAndKeep(client, name) {
  const startedIn = generation
  const { body, cacheControl } = await client.get(referenceLists[name], {
    schema: referenceListDocument
  })
  const values = readValues(body)

  const seconds = Math.min(
    config.get('referenceData.cacheSeconds'),
    maxAgeSeconds(cacheControl)
  )
  if (seconds > 0 && startedIn === generation) {
    cache.set(name, {
      values,
      expiresAt: Date.now() + seconds * millisecondsInSecond
    })
  }

  return values
}

async function fetchShared(client, name) {
  const pending = fetchAndKeep(client, name)
  inFlight.set(name, pending)
  try {
    return await pending
  } finally {
    // Not deleted if a drop has already cleared it, or another fetch replaced it
    if (inFlight.get(name) === pending) {
      inFlight.delete(name)
    }
  }
}

/**
 * A reference list: each value with its `id` (its code), `name` and the other
 * attributes. The same frozen list is given to every caller.
 *
 * Users who ask for a list that isn't kept share one fetch, so a cold start or
 * an expiry makes one call, not one for each user. The fetch uses the token of
 * whoever asked first, so a user who shared it and saw it fail makes their own
 * call with their own token: one user's refused token is never another's error.
 * @param {ReturnType<import('./client.js').createCatalogueApiClient>} client
 * @param {keyof typeof referenceLists} name - for example domains
 * @returns {Promise<readonly object[]>}
 */
export async function getReferenceList(client, name) {
  if (!Object.hasOwn(referenceLists, name)) {
    throw new TypeError(`${String(name)} is not a reference list`)
  }

  const cached = cache.get(name)
  if (cached?.expiresAt > Date.now()) {
    return cached.values
  }

  const pending = inFlight.get(name)
  if (pending) {
    try {
      return await pending
    } catch {
      // The failure may be the first user's (their token, their timeout), so
      // this user asks for themselves
    }
  }

  return fetchShared(client, name)
}

/**
 * Drops a list from this instance's cache, for after an administrator adds a
 * value (U23). Other instances show the value within 5 minutes.
 * @param {keyof typeof referenceLists} name
 */
export function dropReferenceList(name) {
  generation += 1
  cache.delete(name)
  inFlight.delete(name)
}

/**
 * Empties the cache. For tests.
 */
export function clearReferenceDataCache() {
  generation += 1
  cache.clear()
  inFlight.clear()
}
