import { listAll } from '#/server/common/helpers/catalogue-api/list-all.js'
import { organisationsPath } from './organisation-paths.js'
import { getReferenceList } from '#/server/common/helpers/catalogue-api/reference-data.js'

/**
 * What the organisation pages offer as choices: the organisation types, and
 * every organisation that could be a parent. Both are read to the end of their
 * lists (UD24), and the organisations afresh each time, so an administrator
 * never misses one that was added a moment ago. Only what the page asks about
 * is read.
 */

function isNamed({ attributes }) {
  return typeof attributes?.name === 'string'
}

/**
 * @param {ReturnType<import('#/server/common/helpers/catalogue-api/client.js').createCatalogueApiClient>} client
 * @param {object} needs
 * @param {boolean} needs.types - whether the page asks for the type
 * @param {boolean} needs.parents - whether the page asks for the parent
 * @returns {Promise<{ types: { id: string, name: string }[], organisations: { id: string, name: string }[] }>}
 */
export async function loadOrganisationChoices(client, { types, parents }) {
  const [typeValues, organisations] = await Promise.all([
    types ? getReferenceList(client, 'organisationTypes') : [],
    parents ? listAll(client, organisationsPath) : { data: [] }
  ])

  return {
    types: typeValues.map(({ id, name }) => ({ id, name })),
    organisations: organisations.data
      .filter(isNamed)
      .map(({ id, attributes }) => ({ id, name: attributes.name }))
  }
}

/**
 * The allow-lists the answers are checked against: only what the page offered.
 * @param {Awaited<ReturnType<typeof loadOrganisationChoices>>} choices
 * @returns {{ typeCodes: string[], organisationIds: string[] }}
 */
export function allowListsOf({ types, organisations }) {
  return {
    typeCodes: types.map(({ id }) => id),
    organisationIds: organisations.map(({ id }) => id)
  }
}
