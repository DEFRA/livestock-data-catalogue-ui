import { config } from '#/config/config.js'
import { readResource } from './json-api.js'
import { clearRecordNamesCache } from './record-names.js'
import { referenceListDocument } from './response-schemas.js'
import { createSharedCache } from './shared-cache.js'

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

const cache = createSharedCache()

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

export async function getReferenceList(client, name) {
  assertReferenceList(name)

  return cache.get(name, () => fetchList(client, name))
}

export async function readReferenceListFresh(client, name) {
  assertReferenceList(name)

  return (await fetchList(client, name)).value
}

export function dropReferenceList(name) {
  cache.drop(name)
}

export function clearReferenceDataCache() {
  cache.clear()
  clearRecordNamesCache()
}
