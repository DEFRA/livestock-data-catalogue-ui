import { invalidResponseError } from '#/server/common/helpers/catalogue-api/errors.js'
import {
  indexIncluded,
  relatedId
} from '#/server/common/helpers/catalogue-api/json-api.js'
import { dataAssetPath } from '#/server/common/helpers/catalogue-api/path-patterns.js'
import { dataAssetDocument } from '#/server/common/helpers/catalogue-api/response-schemas.js'
import { assertCanManage } from '../manage-route.js'
import { loadChoicesFor } from './fields/field-kinds.js'

/**
 * Reads what a question page needs (UI-PAGES.md section 5.5): the data asset
 * as it is now, with its revision (its ETag), which the save sends back as
 * `If-Match` so a change someone else made first is never lost (UD6), and what
 * the questions offer to choose from.
 */

/**
 * The data asset and its revision. An answer with no revision can't be saved
 * safely, so it is treated as one the UI can't use.
 * @param {ReturnType<import('#/server/common/helpers/catalogue-api/client.js').createCatalogueApiClient>} client
 * @param {string} identifier - checked against its pattern by the route
 * @param {string} [include] - what the questions need included
 * @returns {Promise<{ document: { data: object, included?: object[] }, revision: number }>}
 */
export async function readDataAsset(client, identifier, include) {
  const { body, revision } = await client.get(dataAssetPath(identifier), {
    query: include ? { include } : {},
    schema: dataAssetDocument
  })
  if (revision === null) {
    throw invalidResponseError('GET', ['etag: missing'])
  }

  return { document: body, revision }
}

/**
 * @typedef {object} QuestionContext
 * @property {string} identifier
 * @property {object} data - the data asset
 * @property {Map<string, object>} included - the records included with it
 * @property {number} revision
 * @property {string|null} state - its publication state's code
 * @property {string} title
 * @property {Record<string, object[]>} choices - what each question offers
 */

/**
 * The context of a question page from a data asset the API sent.
 * @param {object} options
 * @param {string} options.identifier
 * @param {{ data: object, included?: object[] }} options.document
 * @param {number} options.revision
 * @param {Record<string, object[]>} options.choices
 * @returns {QuestionContext}
 */
export function contextFrom({ identifier, document, revision, choices }) {
  return {
    identifier,
    data: document.data,
    included: indexIncluded(document),
    revision,
    state: relatedId(document.data, 'publicationState'),
    title: document.data.attributes.titleName,
    choices
  }
}

/**
 * The context of a question page. It is "Page not found" for anyone who
 * doesn't manage the data asset.
 * @param {import('@hapi/hapi').Request} request
 * @param {{ fields: object[], include?: string }} question
 * @returns {Promise<QuestionContext>}
 */
export async function readQuestionContext(request, question) {
  const client = request.catalogueApi
  const { identifier } = request.params
  const [{ document, revision }, choices] = await Promise.all([
    readDataAsset(client, identifier, question.include),
    loadChoicesFor(client, question.fields)
  ])
  assertCanManage(request, document)

  return contextFrom({ identifier, document, revision, choices })
}
