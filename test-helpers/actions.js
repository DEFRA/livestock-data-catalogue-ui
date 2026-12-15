import { jsonApiMediaType, stubBackend } from './catalogue-api.js'
import {
  checksAnswer,
  checksPath,
  completeDocument,
  dataAssetAnswer,
  dataAssetPath,
  identifier
} from './manage-data-asset.js'
import { manageHandlers, publicationStatesAnswer } from './manage.js'
import { changedAnswer } from './questions.js'
import {
  ids,
  listAnswer,
  organisationResource,
  personResource
} from './records.js'

export const base = `/manage/data-assets/${identifier}`
export const reviewAddress = `${base}/review/record`
export const deprecateAddress = `${base}/deprecate`
export const retireAddress = `${base}/retire`
export const deleteAddress = `${base}/delete`
export const deprecatedAddress = `${base}/deprecated`
export const retiredAddress = `${base}/retired`
export const deletedAddress = '/manage/data-assets/deleted'
export const dataAssetsPath = '/v1/data-assets'
export const peoplePath = '/v1/people'
export const deprecationsPath = `${dataAssetPath}/deprecations`
export const retirementsPath = `${dataAssetPath}/retirements`

const id = (number) =>
  `00000000-0000-4000-8000-${String(number).padStart(12, '0')}`

export const people = Object.freeze({
  first: id(701),
  second: id(702)
})

const changeId = id(901)

export const allActions = Object.freeze({
  canDeprecate: true,
  canRetire: true,
  canDelete: true
})

export function peopleAnswer(
  everyone = [
    personResource({ id: people.first, name: 'Example Reviewer' }),
    personResource({
      id: people.second,
      name: 'Example Approver',
      email: 'example.approver@example.gov.uk'
    })
  ]
) {
  return listAnswer(everyone, {
    path: peoplePath,
    extra: {
      included: [
        organisationResource({ id: ids.agency, name: 'Example Agency' })
      ]
    }
  })
}

export function actionAnswer(changeTypeCode) {
  return [
    JSON.stringify({
      data: {
        type: 'dataAssetChanges',
        id: changeId,
        attributes: { changeTypeCode }
      },
      meta: { returnedToDraft: false }
    }),
    {
      status: 201,
      headers: { 'content-type': jsonApiMediaType, etag: '"4"' }
    }
  ]
}

export function deletedAnswer() {
  return [undefined, { status: 204 }]
}

export function refusalAnswer(status, code, meta, pointer) {
  return [
    JSON.stringify({
      errors: [
        {
          status: String(status),
          code,
          ...(pointer ? { source: { pointer } } : {}),
          ...(meta ? { meta } : {})
        }
      ]
    }),
    { status, headers: { 'content-type': jsonApiMediaType } }
  ]
}

export function searchResult(dataAssetIdentifier, title) {
  return {
    type: 'dataAssets',
    id: dataAssetIdentifier,
    attributes: { titleName: title, description: 'A made-up description' },
    links: { self: `${dataAssetsPath}/${dataAssetIdentifier}` }
  }
}

export function lookedUp(dataAssetIdentifier, title, state = 'PUBLISHED') {
  const body = completeDocument({ state })
  body.data.id = dataAssetIdentifier
  body.data.attributes.titleName = title
  return dataAssetAnswer(body)
}

export function stubActionsApi({
  document = completeDocument({ state: 'DRAFT', permissions: allActions }),
  revision = 3,
  roles = ['DataSteward'],
  results = [],
  total = results.length,
  lookups = {},
  answer,
  returnedToDraft = false,
  overrides = {}
} = {}) {
  const state = {
    document,
    revision,
    results,
    total,
    requests: [],
    searches: []
  }

  function change(method, path, handle) {
    return [
      `${method} ${path}`,
      async (request) => {
        state.requests.push({
          method,
          path,
          document: method === 'DELETE' ? undefined : await request.json(),
          ifMatch: request.headers.get('if-match')
        })
        return answer ? answer(request, state) : handle()
      }
    ]
  }

  stubBackend(
    manageHandlers(
      {
        [`GET ${dataAssetPath}`]: () =>
          dataAssetAnswer(state.document, state.revision),
        [`GET ${checksPath}`]: () => checksAnswer(),
        'GET /v1/publication-states': () => publicationStatesAnswer(),
        [`GET ${peoplePath}`]: () => peopleAnswer(),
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
          Object.entries(lookups).map(([lookedUpIdentifier, found]) => [
            `GET ${dataAssetsPath}/${lookedUpIdentifier}`,
            () => found
          ])
        ),
        ...Object.fromEntries([
          change('PATCH', dataAssetPath, () =>
            changedAnswer(state.document, { returnedToDraft })
          ),
          change('POST', deprecationsPath, () => actionAnswer('DEPRECATED')),
          change('POST', retirementsPath, () => actionAnswer('RETIRED')),
          change('DELETE', dataAssetPath, deletedAnswer)
        ]),
        ...overrides
      },
      { roles }
    )
  )

  return state
}

export { submitForm } from './responsibility.js'
