import { recordPath } from '#/server/common/helpers/catalogue-api/path-patterns.js'
import { organisationDocument } from '#/server/common/helpers/catalogue-api/response-schemas.js'
import { invalidResponseError } from '#/server/common/helpers/catalogue-api/errors.js'

/**
 * Reads an organisation to change it: its answers, and the revision (its
 * ETag) that the save sends back as `If-Match`, so a change someone else made
 * first is never lost (UD6). An answer with no revision can't be saved safely,
 * so it is treated as one the UI can't use.
 * @param {ReturnType<import('#/server/common/helpers/catalogue-api/client.js').createCatalogueApiClient>} client
 * @param {string} id - the organisation's ID, from a validated address
 * @returns {Promise<{ resource: object, revision: number }>}
 */
export async function readOrganisationToChange(client, id) {
  const { body, revision } = await client.get(recordPath('organisations', id), {
    schema: organisationDocument
  })
  if (revision === null) {
    throw invalidResponseError('GET', ['etag: missing'])
  }

  return { resource: body.data, revision }
}
