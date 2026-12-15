import { stubBackend, jsonApiMediaType } from './catalogue-api.js'
import {
  completeDocument,
  dataAssetAnswer,
  dataAssetPath,
  identifier
} from './manage-data-asset.js'
import { manageHandlers } from './manage.js'

export const questionBase = `/manage/data-assets/${identifier}`

export function changedAnswer(
  document,
  { returnedToDraft = false, revision = 4 } = {}
) {
  return [
    JSON.stringify({ ...document, meta: { returnedToDraft } }),
    {
      status: 200,
      headers: {
        'content-type': jsonApiMediaType,
        etag: `"${revision}"`
      }
    }
  ]
}

export function stubQuestionApi({
  document = completeDocument({ state: 'DRAFT' }),
  revision = 3,
  patch,
  overrides = {},
  ...user
} = {}) {
  const state = { document, revision, patch, sent: undefined, patches: 0 }

  stubBackend(
    manageHandlers(
      {
        [`GET ${dataAssetPath}`]: () =>
          dataAssetAnswer(state.document, state.revision),
        [`PATCH ${dataAssetPath}`]: async (request) => {
          state.patches += 1
          state.sent = {
            document: await request.json(),
            ifMatch: request.headers.get('if-match')
          }
          return state.patch
            ? state.patch(state)
            : changedAnswer(state.document)
        },
        ...overrides
      },
      user
    )
  )

  return state
}
