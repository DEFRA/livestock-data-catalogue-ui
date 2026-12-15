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

export async function loadNames(client, listNames) {
  const lists = await Promise.all(
    listNames.map(async (name) => [name, await referenceNames(client, name)])
  )
  return Object.fromEntries(lists)
}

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
