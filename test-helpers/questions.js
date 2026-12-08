import { stubBackend, jsonApiMediaType } from './catalogue-api.js'
import {
  completeDocument,
  dataAssetAnswer,
  dataAssetPath,
  identifier
} from './manage-data-asset.js'
import { manageHandlers } from './manage.js'

/**
 * Helpers for the question page tests (UI-PAGES.md section 5.5), which stub
 * the backend for a data asset the user manages, with PATCH answering as the
 * API does: the changed data asset, its new revision and
 * `meta.returnedToDraft` (UD17). Made-up data only.
 */

export const questionBase = `/manage/data-assets/${identifier}`

/**
 * The API's answer to a change.
 * @param {object} document - the changed data asset, as a document
 * @param {object} [options]
 * @param {boolean} [options.returnedToDraft]
 * @param {number} [options.revision] - the new revision, the ETag
 * @returns {[string, object]}
 */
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

/**
 * Stubs the backend for a question page. The state it returns is a plain
 * object a test can change between calls: `state.document` is what GET
 * answers and `state.revision` its ETag, and `state.sent` is what the last
 * PATCH sent (its document and its `If-Match`).
 * @param {object} [options]
 * @param {object} [options.document] - the data asset, a draft by default
 * @param {number} [options.revision]
 * @param {(state: object) => unknown} [options.patch] - the answer to a PATCH
 * @param {Record<string, (request: Request) => unknown>} [options.overrides]
 * @param {object} [options.user] - roles and personId, as `manageHandlers`
 * takes
 */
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
