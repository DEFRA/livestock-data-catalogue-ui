import { jsonApiMediaType, stubBackend } from './catalogue-api.js'
import {
  checksAnswer,
  checksPath,
  completeDocument,
  dataAssetAnswer,
  dataAssetPath,
  identifier
} from './manage-data-asset.js'
import { manageHandlers } from './manage.js'
import { ids as fixtureIds } from './data-asset-fixtures.js'
import { listAnswer } from './records.js'
import { changedAnswer } from './questions.js'

export const base = `/manage/data-assets/${identifier}`
export const informationAssetAddress = `${base}/information-asset`
export const chooseAddress = `${informationAssetAddress}/choose`
export const addAddress = `${informationAssetAddress}/add`
export const informationAssetsPath = '/v1/information-assets'

const id = (number) =>
  `00000000-0000-4000-8000-${String(number).padStart(12, '0')}`

export const ids = Object.freeze({
  example: fixtureIds.informationAsset,
  other: id(402),
  created: id(499)
})

export function informationAssetResource({
  id: recordId = ids.example,
  name = 'Example Information Asset',
  retention = '7 years after the last change',
  classification = 'OFFICIAL'
} = {}) {
  return {
    type: 'informationAssets',
    id: recordId,
    attributes: { name, retentionPeriodDescription: retention },
    relationships: {
      securityClassification: {
        data: { type: 'securityClassifications', id: classification }
      }
    },
    meta: {
      systemCreatedDateTime: '2026-10-01T09:00:00.000Z',
      systemUpdatedDateTime: '2026-10-01T09:00:00.000Z',
      systemRevisionNumber: 1
    }
  }
}

export const defaultAssets = () => [
  informationAssetResource({ id: ids.example }),
  informationAssetResource({
    id: ids.other,
    name: 'Another Information Asset',
    retention: '2 years',
    classification: 'OFFICIAL_SENSITIVE'
  })
]

export function informationAssetDocument({
  state = 'DRAFT',
  permissions,
  hasNone = false
} = {}) {
  const document = completeDocument({ state, permissions })
  if (hasNone) {
    document.data.relationships.informationAsset = { data: null }
    document.included = document.included.filter(
      ({ type }) => type !== 'informationAssets'
    )
  }
  return document
}

function createdAnswer() {
  return [
    JSON.stringify({
      data: informationAssetResource({
        id: ids.created,
        name: 'Example New Information Asset'
      })
    }),
    { status: 201, headers: { 'content-type': jsonApiMediaType } }
  ]
}

export function stubInformationAssetApi({
  document = informationAssetDocument(),
  revision = 3,
  roles = ['DataSteward'],
  assets = defaultAssets(),
  overrides = {},
  answer,
  returnedToDraft = false
} = {}) {
  const state = { document, revision, requests: [] }

  function change(path, method, handle) {
    return [
      `${method} ${path}`,
      async (request) => {
        state.requests.push({
          method,
          path,
          document: await request.json(),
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
        [`GET ${informationAssetsPath}`]: (request) => {
          const query = new URL(request.url).searchParams
          const page = Number(query.get('page[number]') ?? 1)
          const size = Number(query.get('page[size]') ?? 10)

          return listAnswer(assets.slice((page - 1) * size, page * size), {
            path: informationAssetsPath,
            page,
            size,
            total: assets.length,
            totalPages: Math.ceil(assets.length / size)
          })
        },
        ...Object.fromEntries([
          change(informationAssetsPath, 'POST', createdAnswer),
          change(dataAssetPath, 'PATCH', () =>
            changedAnswer(state.document, { returnedToDraft })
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
