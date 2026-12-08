import { stubBackend } from './catalogue-api.js'
import {
  checksAnswer,
  checksPath,
  completeDocument,
  dataAssetAnswer,
  dataAssetPath,
  publishedAnswer
} from './manage-data-asset.js'
import { manageHandlers, publicationStatesAnswer } from './manage.js'

/**
 * Helpers for the pages that publish a data asset (UI-PAGES.md sections 5.10
 * and 5.11), which stub the backend for a draft the user manages, with POST
 * answering as the API does (UD17). Made-up data only.
 */

/** A complete draft that the user may publish, as a manager reads it */
export function publishableDocument(permissions = {}) {
  return completeDocument({
    state: 'DRAFT',
    permissions: { canPublish: true, ...permissions }
  })
}

/**
 * Stubs the backend for the pages that publish. The state it returns is a plain
 * object a test can change between calls: `state.document` is what GET answers
 * and `state.revision` its ETag, `state.checks` and `state.recommendations` are
 * what the publication checks say, and `state.sent` is what the last POST sent
 * (its document and its `If-Match`). A POST publishes the data asset unless the
 * test gives `post`.
 * @param {object} [options]
 * @param {object} [options.document]
 * @param {number} [options.revision]
 * @param {[string, string][]} [options.checks] - the code and member of each
 * @param {[string, string][]} [options.recommendations]
 * @param {(state: object) => unknown} [options.post] - the answer to a POST
 * @param {Record<string, (request: Request) => unknown>} [options.overrides]
 * @param {object} [options.user] - roles and personId, as `manageHandlers`
 * takes
 */
export function stubPublishApi({
  document = publishableDocument(),
  revision = 3,
  checks = [],
  recommendations = [],
  post,
  overrides = {},
  ...user
} = {}) {
  const state = {
    document,
    revision,
    checks,
    recommendations,
    post,
    sent: undefined,
    posts: 0
  }

  stubBackend(
    manageHandlers(
      {
        [`GET ${dataAssetPath}`]: () =>
          dataAssetAnswer(state.document, state.revision),
        [`GET ${checksPath}`]: () =>
          checksAnswer(state.checks, state.recommendations),
        'GET /v1/publication-states': () => publicationStatesAnswer(),
        [`POST ${dataAssetPath}/publications`]: async (request) => {
          state.posts += 1
          state.sent = {
            document: await request.json(),
            ifMatch: request.headers.get('if-match')
          }
          if (state.post) {
            return state.post(state)
          }
          state.document = completeDocument({
            state: 'PUBLISHED',
            permissions: { canPublish: false }
          })
          return publishedAnswer({ recommendations: state.recommendations })
        },
        ...overrides
      },
      user
    )
  )

  return state
}
