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

export function resolveQuestion(definition, details) {
  return definition.resolve
    ? defineQuestion({ ...definition, ...definition.resolve(details) })
    : definition
}

export function assertCanUse(request, definition, document) {
  assertCanManage(request, document)
  const state = relatedId(document.data, 'publicationState')
  if (definition.isAdministratorOnly && state !== publicationStates.retired) {
    assertCanAssignRoles(request, document)
  }
}

function searchQueryOf(request) {
  return request.method === 'post' ? request.payload : request.query
}

export async function readQuestionContext(request, definition) {
  const client = request.catalogueApi
  const { identifier } = request.params
  const { document, revision } = await readDataAsset(
    client,
    identifier,
    definition.include
  )
  assertCanUse(request, definition, document)

  const question = resolveQuestion(definition, {
    data: document.data,
    included: indexIncluded(document),
    params: request.params,
    request
  })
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
