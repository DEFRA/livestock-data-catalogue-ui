import Boom from '@hapi/boom'

import {
  CatalogueApiError,
  invalidResponseError
} from '#/server/common/helpers/catalogue-api/errors.js'
import { dataAssetPath } from '#/server/common/helpers/catalogue-api/path-patterns.js'
import { dataAssetDocument } from '#/server/common/helpers/catalogue-api/response-schemas.js'
import { referenceNames } from '#/server/common/helpers/data-assets/names.js'
import { logSecurityEvent } from '#/server/common/helpers/logging/security-event.js'

const invalidQueryParameter = 'INVALID_QUERY_PARAMETER'

/**
 * The names in the reference lists a page shows.
 * @param {ReturnType<import('#/server/common/helpers/catalogue-api/client.js').createCatalogueApiClient>} client
 * @param {string[]} listNames - from a section's summary
 * @returns {Promise<Record<string, Map<string, string>>>}
 */
export async function loadNames(client, listNames) {
  const lists = await Promise.all(
    listNames.map(async (name) => [name, await referenceNames(client, name)])
  )
  return Object.fromEntries(lists)
}

/**
 * Reads a data asset with what a manage page shows. What only managers may ask
 * for, such as the approver, is refused with 400 to anyone else: they manage no
 * such data asset, so for them the page doesn't exist.
 * @param {import('@hapi/hapi').Request} request
 * @param {object} options
 * @param {string} options.identifier - checked against its pattern by the route
 * @param {string} [options.include] - what to include with it
 * @param {boolean} [options.isManagerOnly] - `include` asks for something the
 * API gives only to those who manage the data asset
 * @param {boolean} [options.needsRevision] - the page changes something, so an
 * answer with no revision is one it can't use
 * @returns {Promise<{ body: any, revision: number|null }>}
 */
export async function readManagedDataAsset(
  request,
  { identifier, include, isManagerOnly = false, needsRevision = false }
) {
  try {
    const { body, revision } = await request.catalogueApi.get(
      dataAssetPath(identifier),
      {
        query: include ? { include } : {},
        schema: dataAssetDocument
      }
    )
    if (needsRevision && revision === null) {
      throw invalidResponseError('GET', ['etag: missing'])
    }
    return { body, revision }
  } catch (error) {
    if (
      isManagerOnly &&
      error instanceof CatalogueApiError &&
      error.hasCode(invalidQueryParameter)
    ) {
      logSecurityEvent(
        request,
        'manage-page-refused',
        'A user asked for a manage page of a data asset they do not manage'
      )
      throw Boom.notFound()
    }
    throw error
  }
}
