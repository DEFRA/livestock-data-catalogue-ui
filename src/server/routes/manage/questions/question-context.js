import { invalidResponseError } from '#/server/common/helpers/catalogue-api/errors.js'
import {
  indexIncluded,
  relatedId
} from '#/server/common/helpers/catalogue-api/json-api.js'
import { dataAssetPath } from '#/server/common/helpers/catalogue-api/path-patterns.js'
import { dataAssetDocument } from '#/server/common/helpers/catalogue-api/response-schemas.js'
import { publicationStates } from '#/server/common/helpers/data-assets/publication-state-tag.js'
import { assertCanAssignRoles, assertCanManage } from '../manage-route.js'
import { defineQuestion } from './definitions/question-helpers.js'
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
 * @property {{ choices: object[], view: object }} [search] - what the page's
 * search found, for a page that has one
 */

/**
 * The context of a question page from a data asset the API sent.
 * @param {object} options
 * @param {string} options.identifier
 * @param {{ data: object, included?: object[] }} options.document
 * @param {number} options.revision
 * @param {Record<string, object[]>} options.choices
 * @param {{ choices: object[], view: object }} [options.search]
 * @returns {QuestionContext}
 */
export function contextFrom({
  identifier,
  document,
  revision,
  choices,
  search
}) {
  return {
    identifier,
    data: document.data,
    included: indexIncluded(document),
    revision,
    state: relatedId(document.data, 'publicationState'),
    title: document.data.attributes.titleName,
    choices,
    search
  }
}

/**
 * The page a definition makes for this data asset. A definition that has
 * words or fields which depend on the data asset (a person's name, the date an
 * assignment started) says so in `resolve`, which gives what differs from the
 * definition, or says the page doesn't exist for this data asset: "Page not
 * found".
 * @param {object} definition - from the definitions
 * @param {{ data: object, included: Map<string, object>, params: object, request: import('@hapi/hapi').Request }} details
 * - `request` is for a page that says something about the request, such as that
 * it asked for a record that isn't there
 * @returns {object} the question, with its fields completed
 */
export function resolveQuestion(definition, details) {
  return definition.resolve
    ? defineQuestion({ ...definition, ...definition.resolve(details) })
    : definition
}

/**
 * Whether the user may use the page for this data asset, from what the API
 * sent: "Page not found" for anyone who doesn't manage it, and, for a page only
 * a catalogue administrator may use, for anyone the API says can't assign roles
 * on it. A retired data asset is for its own page ("You cannot change it"), so
 * it isn't asked about roles. The one check for reading a page, and for reading
 * it again after a change someone else made first.
 * @param {import('@hapi/hapi').Request} request
 * @param {{ isAdministratorOnly?: boolean }} definition
 * @param {{ data: object }} document - a data asset the API sent
 */
export function assertCanUse(request, definition, document) {
  assertCanManage(request, document)
  const state = relatedId(document.data, 'publicationState')
  if (definition.isAdministratorOnly && state !== publicationStates.retired) {
    assertCanAssignRoles(request, document)
  }
}

/**
 * Where the search words are: the address's query for a GET, which is a form
 * that searches, and the body of a POST, which is the form that saves and sends
 * them back in a hidden field, so they are never in the address of a request
 * that changes anything.
 * @param {import('@hapi/hapi').Request} request
 * @returns {Record<string, unknown>}
 */
function searchQueryOf(request) {
  return request.method === 'post' ? request.payload : request.query
}

/**
 * The page and its context. It is "Page not found" for anyone who doesn't
 * manage the data asset, or, for a page only a catalogue administrator may
 * use, can't assign roles on it.
 * @param {import('@hapi/hapi').Request} request
 * @param {{ fields: object[], include?: string }} definition
 * @returns {Promise<{ question: object, context: QuestionContext }>}
 */
export async function readQuestionContext(request, definition) {
  const client = request.catalogueApi
  const { identifier } = request.params
  const { document, revision } = await readDataAsset(
    client,
    identifier,
    definition.include
  )
  // Only for someone who may use the page, so what it offers (every person,
  // every organisation) is never read for anyone else
  assertCanUse(request, definition, document)

  const question = resolveQuestion(definition, {
    data: document.data,
    included: indexIncluded(document),
    params: request.params,
    request
  })
  // A page for a user who has to start again has nothing to offer
  if (question.startAgainAt) {
    return {
      question,
      context: contextFrom({ identifier, document, revision, choices: {} })
    }
  }

  const [choices, search] = await Promise.all([
    loadChoicesFor(client, question.fields),
    question.search?.load({
      client,
      query: searchQueryOf(request),
      identifier
    })
  ])

  return {
    question,
    context: contextFrom({
      identifier,
      document,
      revision,
      choices: search
        ? { ...choices, [question.search.fieldId]: search.choices }
        : choices,
      search
    })
  }
}
