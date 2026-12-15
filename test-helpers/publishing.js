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

export function publishableDocument(permissions = {}) {
  return completeDocument({
    state: 'DRAFT',
    permissions: { canPublish: true, ...permissions }
  })
}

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
