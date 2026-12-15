import { meResponse } from './catalogue-api.js'
import { catalogueHandlers } from './catalogue-stubs.js'
import {
  ids,
  listAnswer,
  referenceListAnswer,
  referenceValueResource
} from './records.js'

export const dataAssetsPath = '/v1/data-assets'

export function manageHandlers(
  overrides = {},
  { roles = ['DataSteward'], personId } = {}
) {
  return catalogueHandlers({
    'GET /v1/me': () => meResponse(roles, personId),
    ...overrides
  })
}

export function publicationStatesAnswer() {
  return referenceListAnswer(
    [
      ['DRAFT', 'Draft'],
      ['PUBLISHED', 'Published'],
      ['DEPRECATED', 'Deprecated'],
      ['RETIRED', 'Retired']
    ].map(([code, name]) =>
      referenceValueResource('publicationStates', { code, name })
    )
  )
}

export function managedSummary({
  identifier = 'DA11111',
  title = 'Example Animal Movements',
  state = 'DRAFT',
  metadataDate = '2026-11-20',
  nextReviewDate
} = {}) {
  return {
    type: 'dataAssets',
    id: identifier,
    attributes: {
      titleName: title,
      description: 'A made-up description',
      metadataDate,
      ...(nextReviewDate ? { nextReviewDate } : {})
    },
    relationships: {
      organisation: { data: { type: 'organisations', id: ids.agency } },
      publicationState: { data: { type: 'publicationStates', id: state } }
    },
    links: { self: `${dataAssetsPath}/${identifier}` }
  }
}

export function managedListAnswer(resources, options = {}) {
  return listAnswer(resources, { path: dataAssetsPath, ...options })
}
