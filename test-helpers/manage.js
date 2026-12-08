import { meResponse } from './catalogue-api.js'
import { catalogueHandlers } from './catalogue-stubs.js'
import {
  ids,
  listAnswer,
  referenceListAnswer,
  referenceValueResource
} from './records.js'

/**
 * Helpers for the manage page tests (UI-PAGES.md section 5), which stub the
 * backend for a signed-in data steward or catalogue administrator.
 */

export const dataAssetsPath = '/v1/data-assets'

/**
 * The stubbed backend's answers for a signed-in user with these roles, and a
 * registered person unless told otherwise. The lists and reference data are
 * the contract's examples, unless a test changes them.
 * @param {Record<string, (request: Request) => unknown>} [overrides]
 * @param {object} [user]
 * @param {string[]} [user.roles]
 * @param {string|null} [user.personId] - null for a user who is not a
 * registered person
 */
export function manageHandlers(
  overrides = {},
  { roles = ['DataSteward'], personId } = {}
) {
  return catalogueHandlers({
    'GET /v1/me': () => meResponse(roles, personId),
    ...overrides
  })
}

/**
 * The 4 publication states, which the contract's example only gives 2 of.
 * @returns {[string, object]}
 */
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

/**
 * A data asset as the list of data assets the user manages gives it: a
 * summary.
 * @param {object} [options]
 */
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

/**
 * A page of the data assets the user manages.
 * @param {object[]} resources - from `managedSummary`
 * @param {object} [options] - as `listAnswer` takes
 * @returns {[string, object]}
 */
export function managedListAnswer(resources, options = {}) {
  return listAnswer(resources, { path: dataAssetsPath, ...options })
}
