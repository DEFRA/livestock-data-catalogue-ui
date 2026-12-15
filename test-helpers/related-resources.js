import { jsonApiMediaType, stubBackend } from './catalogue-api.js'
import { referenceListAnswer, referenceValueResource } from './records.js'
import {
  checksAnswer,
  checksPath,
  completeDocument,
  dataAssetAnswer,
  dataAssetPath,
  identifier
} from './manage-data-asset.js'
import { manageHandlers } from './manage.js'
import { listAnswer } from './records.js'
import { changedAnswer } from './questions.js'

export const base = `/manage/data-assets/${identifier}`
export const relatedAddress = `${base}/related-resources`
export const addAddress = `${relatedAddress}/add`
export const dataAssetAddress = `${addAddress}/data-asset`
export const webAddressAddress = `${addAddress}/web-address`
export const relationshipsPath = `${dataAssetPath}/data-asset-relationships`
export const dataAssetsPath = '/v1/data-assets'

const id = (number) =>
  `00000000-0000-4000-8000-${String(number).padStart(12, '0')}`

export const ids = Object.freeze({
  derived: id(901),
  external: id(902),
  hidden: id(903),
  insecure: id(904),
  unseen: id(905),
  replaces: id(906),
  created: id(999),
  missing: id(998)
})

export const relationshipTypes = [
  ['DERIVED_FROM', 'Derived from'],
  ['RELATED_TO', 'Related to'],
  ['REFERENCED_BY', 'Referenced by'],
  ['REPLACES', 'Replaces'],
  ['REPLACED_BY', 'Replaced by']
]

export function relationshipTypesAnswer() {
  return referenceListAnswer(
    relationshipTypes.map(([code, name]) =>
      referenceValueResource('relationshipTypes', {
        code,
        name,
        description: `${name} the target`
      })
    )
  )
}

export function relationshipResource({
  id: relationshipId,
  type = 'DERIVED_FROM',
  target,
  description
}) {
  const isDataAsset = target.startsWith('DA')
  return {
    type: 'dataAssetRelationships',
    id: relationshipId,
    attributes: {
      targetResourceIdentifier: target,
      ...(description ? { description } : {})
    },
    relationships: {
      relationshipType: { data: { type: 'relationshipTypes', id: type } },
      target: {
        data: isDataAsset ? { type: 'dataAssets', id: target } : null
      }
    }
  }
}

export function targetResource(identifierOfTarget, title) {
  return {
    type: 'dataAssets',
    id: identifierOfTarget,
    ...(title ? { attributes: { titleName: title } } : {})
  }
}

export function relatedDocument({
  state = 'DRAFT',
  permissions,
  relationships,
  targets
} = {}) {
  const document = completeDocument({ state, permissions })
  if (relationships) {
    document.data.relationships.dataAssetRelationships = {
      data: relationships.map(({ type, id: relationshipId }) => ({
        type,
        id: relationshipId
      }))
    }
    document.included = [
      ...document.included.filter(
        ({ type }) => type !== 'dataAssetRelationships' && type !== 'dataAssets'
      ),
      ...relationships,
      ...(targets ?? [])
    ]
  }
  return document
}

export function searchResult(dataAssetIdentifier, title) {
  return {
    type: 'dataAssets',
    id: dataAssetIdentifier,
    attributes: { titleName: title, description: 'A made-up description' },
    links: { self: `${dataAssetsPath}/${dataAssetIdentifier}` }
  }
}

export function lookedUp(dataAssetIdentifier, title) {
  const body = completeDocument({ state: 'PUBLISHED' })
  body.data.id = dataAssetIdentifier
  body.data.attributes.titleName = title
  return dataAssetAnswer(body)
}

function createdAnswer({ returnedToDraft }) {
  return [
    JSON.stringify({
      data: relationshipResource({
        id: ids.created,
        target: 'DA11112'
      }),
      meta: { returnedToDraft }
    }),
    {
      status: 201,
      headers: { 'content-type': jsonApiMediaType, etag: '"4"' }
    }
  ]
}

export function stubRelatedApi({
  document = relatedDocument(),
  revision = 3,
  roles = ['DataSteward'],
  results = [],
  total = results.length,
  lookups = {},
  overrides = {},
  answer,
  returnedToDraft = false
} = {}) {
  const state = {
    document,
    revision,
    results,
    total,
    requests: [],
    searches: []
  }

  function change(path, method, handle) {
    return [
      `${method} ${path}`,
      async (request) => {
        const hasBody = method !== 'DELETE'
        state.requests.push({
          method,
          path,
          document: hasBody ? await request.json() : undefined,
          ifMatch: request.headers.get('if-match')
        })
        return answer ? answer(request, state) : handle()
      }
    ]
  }

  const relationshipIds = [
    ...document.included
      .filter(({ type }) => type === 'dataAssetRelationships')
      .map((record) => record.id),
    ids.created,
    ids.missing
  ]

  stubBackend(
    manageHandlers(
      {
        [`GET ${dataAssetPath}`]: () =>
          dataAssetAnswer(state.document, state.revision),
        [`GET ${checksPath}`]: () => checksAnswer(),
        'GET /v1/relationship-types': relationshipTypesAnswer,
        [`GET ${dataAssetsPath}`]: (request) => {
          state.searches.push(
            Object.fromEntries(new URL(request.url).searchParams)
          )
          return listAnswer(state.results, {
            path: dataAssetsPath,
            total: state.total,
            size: 11
          })
        },
        ...Object.fromEntries(
          Object.entries(lookups).map(([lookedUpIdentifier, answerOf]) => [
            `GET ${dataAssetsPath}/${lookedUpIdentifier}`,
            () => answerOf
          ])
        ),
        ...Object.fromEntries([
          change(relationshipsPath, 'POST', () =>
            createdAnswer({ returnedToDraft })
          ),
          change(dataAssetPath, 'PATCH', () =>
            changedAnswer(state.document, { returnedToDraft })
          ),
          ...relationshipIds.map((relationshipId) =>
            change(`${relationshipsPath}/${relationshipId}`, 'DELETE', () =>
              changedAnswer({}, { returnedToDraft })
            )
          )
        ]),
        ...overrides
      },
      { roles }
    )
  )

  return state
}

export { submitForm } from './responsibility.js'
