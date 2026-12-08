import { invalidResponseError } from '#/server/common/helpers/catalogue-api/errors.js'
import { listAll } from '#/server/common/helpers/catalogue-api/list-all.js'
import { recordPath } from '#/server/common/helpers/catalogue-api/path-patterns.js'
import { deliveryGroupDocument } from '#/server/common/helpers/catalogue-api/response-schemas.js'
import { dropRecordNames } from '#/server/common/helpers/catalogue-api/record-names.js'
import { rememberMessage } from '../admin-message.js'
import { redirectTo } from '../admin-pages.js'
import { organisationsPath } from '../organisations/organisation-paths.js'
import { deliveryGroupsPath } from './delivery-group-paths.js'

/**
 * What the delivery group pages read and do around a save (UI-PAGES.md
 * section 6.3).
 */

function isNamed({ attributes }) {
  return typeof attributes?.name === 'string'
}

/**
 * Every organisation, for the radios, read to the end of its pages (UD24) and
 * afresh each time, so an administrator never misses one that was added a
 * moment ago.
 * @param {ReturnType<import('#/server/common/helpers/catalogue-api/client.js').createCatalogueApiClient>} client
 * @returns {Promise<{ id: string, name: string }[]>}
 */
export async function loadOrganisations(client) {
  const { data } = await listAll(client, organisationsPath)

  return data
    .filter(isNamed)
    .map(({ id, attributes }) => ({ id, name: attributes.name }))
}

/**
 * Reads a delivery group to change it: its answers, and the revision (its
 * ETag) that the save sends back as `If-Match`, so a change someone else made
 * first is never lost (UD6). An answer with no revision can't be saved safely,
 * so it is treated as one the UI can't use.
 * @param {ReturnType<import('#/server/common/helpers/catalogue-api/client.js').createCatalogueApiClient>} client
 * @param {string} id - the delivery group's ID, from a validated address
 * @returns {Promise<{ resource: object, revision: number }>}
 */
export async function readDeliveryGroupToChange(client, id) {
  const { body, revision } = await client.get(
    recordPath('delivery-groups', id),
    { schema: deliveryGroupDocument }
  )
  if (revision === null) {
    throw invalidResponseError('GET', ['etag: missing'])
  }

  return { resource: body.data, revision }
}

/**
 * What every save of a delivery group does at the end: forgets the cached
 * delivery group names, so the change shows at once, tells the next page what
 * happened, and sends the user there (post, redirect, get).
 * @param {import('@hapi/hapi').Request} request
 * @param {import('@hapi/hapi').ResponseToolkit} h
 * @param {object} saved
 * @param {string} saved.message - for the success banner
 * @param {string} saved.address - the page to go to
 */
export function finishSave(request, h, { message, address }) {
  dropRecordNames(deliveryGroupsPath)
  rememberMessage(request, message)
  return redirectTo(h, address)
}
