import { statusCodes } from '#/server/common/constants/status-codes.js'

/**
 * What an error from the catalogue API means for the user (UD7).
 *
 * The UI decides by the error's `code`, never by the status alone: a 404 with a
 * field code such as `UNKNOWN_CODE` is a field error, not "Page not found".
 * Every code the backend can send is in the table below, from
 * UI-PAGES.md section 3.2, and a test fails when the pinned OpenAPI document
 * has a code that isn't here.
 */

export const errorKinds = {
  // Something the user can fix in a form field: an error message on the field
  field: 'field',
  // The user can't use the page, or it doesn't exist for them: "Page not found"
  notFound: 'not-found',
  // The user's own answers conflict with the data asset's state: a refusal page
  refusal: 'refusal',
  // A publication check: an action in "You need to:"
  check: 'check',
  // A recommendation shown with the checks, never a refusal
  recommendation: 'recommendation',
  // Someone else changed the record first (412)
  revision: 'revision',
  // The token was refused: sign in again, once
  signIn: 'sign-in',
  // Something the UI never sends or never does: a UI defect, so the problem page
  problem: 'problem',
  // The backend, the directory, the network or a timeout: the problem page
  unavailable: 'unavailable',
  tooManyRequests: 'too-many-requests',
  // A response that didn't match what the UI reads
  invalidResponse: 'invalid-response',
  // The session has no access token, so no call was made
  noAccessToken: 'no-access-token'
}

const { field, notFound, refusal, check, problem, unavailable } = errorKinds

// The codes a form can show against a field. A `null` message means the page
// gives the words, because they differ from page to page. A message can have
// {placeholders} that the page fills in.
const fieldMessages = {
  REQUIRED: null,
  TOO_LONG: '{field} must be {limit} characters or fewer',
  NOT_A_DATE: '{dateName} must be a real date',
  NOT_A_REAL_DATE: '{dateName} must be a real date',
  INVALID_URI: 'Enter the {addressName} in the correct format, like {example}',
  INVALID_FORMAT:
    'Code must be capital letters, numbers, underscores or hyphens',
  NEGATIVE_BYTE_SIZE: 'Size cannot be negative',
  REVIEW_FREQUENCY_TOO_LOW: 'Review frequency must be at least 1 month',
  REVIEW_FREQUENCY_TOO_HIGH: 'Review frequency must be 120 months or fewer',
  SEARCH_TERMS_TOO_LONG: 'Search terms must be 100 characters or fewer',
  SEARCH_TERMS_TOO_SHORT: 'Enter at least 2 characters of their name',
  TOO_MANY_ITEMS: 'Enter 30 keywords or fewer',
  UNKNOWN_CODE: null,
  UNKNOWN_ORGANISATION: null,
  UNKNOWN_PARENT_ORGANISATION: 'Select the parent organisation, or select None',
  UNKNOWN_DELIVERY_GROUP: 'Select a delivery group, or select None',
  UNKNOWN_INFORMATION_ASSET:
    'Select the information asset that governs this data asset',
  UNKNOWN_DATA_SERVICE: 'Select the data service, or select None',
  UNKNOWN_DATA_ASSET: null,
  CHOOSE_REGISTERED_PERSON: null,
  TITLE_NAME_IN_USE: null,
  NAME_IN_USE: null,
  CODE_IN_USE: 'A value with this code already exists',
  PERSON_ALREADY_REGISTERED: '{name} is already registered',
  DISTRIBUTION_NAME_IN_USE:
    'This data asset already has a distribution with this name',
  RELATIONSHIP_ALREADY_RECORDED:
    'This data asset already has this relationship',
  CUSTODIAN_ALREADY_FROM_DATE:
    'This organisation is already a data custodian from that date',
  DATA_OWNER_OVERLAP: null,
  ASSIGNMENT_OVERLAP: '{name} is already a {role} on these dates',
  LIST_FULL: 'A data asset can have up to {limit} {items}',
  DEPRECATED_MUST_STAY_COMPLETE:
    'Catalogue users can still see this data asset, so it must keep everything it needs to be published',
  DEPRECATED_NEEDS_DATA_OWNER:
    'Catalogue users can still see this data asset, so it must have a data owner. To change who it is, use “Change the data owner”',
  DEPRECATED_NEEDS_DATA_STEWARD:
    'Catalogue users can still see this data asset, so it must have a data steward. Add another data steward before you end this one',
  DEPRECATED_DATA_OWNER_GAP:
    'The new data owner must start the day after {owner} stops, because catalogue users can still see this data asset',
  DATE_ORDER: null,
  CIRCULAR_HIERARCHY:
    '{organisation} cannot be under itself or an organisation below it',
  DELIVERY_MECHANISM_NOT_A_TYPE:
    'API, event stream, file and database view are ways to deliver data. Add them as distribution types instead',
  INVALID_RELATIONSHIP_TARGET:
    'Enter a web address in the correct format, like https://www.example.com/reports',
  RELATED_TO_ITSELF: 'A data asset cannot be related to itself',
  INVALID_REPLACEMENT:
    'Select the data asset that replaces it, or select that none does',
  ROLE_MUST_BE_PERSON: null,
  CUSTODIAN_MUST_BE_ORGANISATION: 'Select the organisation'
}

// Codes that show a page, or need the problem page, not a field message
const otherCodes = {
  FORBIDDEN: notFound,
  NOT_FOUND: notFound,
  DATA_STEWARD_ONLY: notFound,
  ASK_CATALOGUE_ADMINISTRATOR: notFound,
  NO_CURRENT_DATA_OWNER: notFound,
  PERSON_NOT_REGISTERED: refusal,
  INVALID_STATE_CHANGE: refusal,
  PUBLISHED_CANNOT_BE_DELETED: refusal,
  RETIRED_IS_READ_ONLY: refusal,
  DRAFT_IS_LINKED: refusal,
  IDENTIFIERS_EXHAUSTED: refusal,
  DEPRECATED_CANNOT_ADD_DISTRIBUTION: refusal,
  PERSON_NOT_IN_DIRECTORY: refusal,
  REVISION_MISMATCH: errorKinds.revision,
  DATA_CUSTODIAN_RECOMMENDED: errorKinds.recommendation,
  // The backend's own failures. Not for the user to fix, and never to be
  // mistaken for a directory outage
  UNEXPECTED: unavailable,
  DIRECTORY_UNAVAILABLE: unavailable,
  TOO_MANY_REQUESTS: errorKinds.tooManyRequests,
  invalid_token: errorKinds.signIn
}

// Publication checks (UI-PAGES.md section 3.3)
const publicationCheckCodes = [
  'ATTRIBUTE_OUTSTANDING',
  'CATEGORY_REQUIRED',
  'KEYWORD_REQUIRED',
  'JURISDICTION_REQUIRED',
  'DATA_OWNER_REQUIRED',
  'DATA_STEWARD_REQUIRED',
  'DATES_CONFLICT',
  'DISTRIBUTION_REQUIRED',
  'DISTRIBUTION_ATTRIBUTE_OUTSTANDING',
  'DISTRIBUTION_FORMAT_REQUIRED',
  'DISTRIBUTION_LICENCE_REQUIRED',
  'DISTRIBUTION_REFERENCE_INVALID',
  'INFORMATION_ASSET_REQUIRED'
]

// Things the UI never sends, so only a defect in the UI can cause them
const uiDefectCodes = [
  'INVALID_DOCUMENT',
  'UNKNOWN_MEMBER',
  'UNKNOWN_LANGUAGE',
  'INVALID_QUERY_PARAMETER',
  'ACCEPTANCE_DATE_IS_SET_ON_PUBLISH',
  'READ_ONLY',
  'IDENTIFIER_IS_GENERATED',
  'USE_PUBLISH',
  'USE_STATE_ACTIONS',
  'OWNING_ORGANISATION_IS_FIXED',
  'UNKNOWN_KEYWORD',
  'NOT_ACCEPTABLE',
  'UNSUPPORTED_MEDIA_TYPE',
  'ID_MISMATCH',
  'TOO_LARGE',
  'REVISION_REQUIRED'
]

function entriesOfKind(kind, codes) {
  return codes.map((code) => [code, { kind, message: null }])
}

/**
 * Every code the UI knows, with what it means and, for field codes, the words
 * that don't depend on the page.
 * @type {Readonly<Record<string, { kind: string, message: string|null }>>}
 */
export const errorTable = Object.freeze({
  ...Object.fromEntries(
    Object.entries(fieldMessages).map(([code, message]) => [
      code,
      { kind: field, message }
    ])
  ),
  ...Object.fromEntries(
    Object.entries(otherCodes).map(([code, kind]) => [
      code,
      { kind, message: null }
    ])
  ),
  ...Object.fromEntries(entriesOfKind(check, publicationCheckCodes)),
  ...Object.fromEntries(entriesOfKind(problem, uiDefectCodes))
})

// When an error holds several codes, the most serious meaning decides what the
// user sees: a UI defect or a refused token beats a field message
const precedence = [
  errorKinds.signIn,
  notFound,
  errorKinds.tooManyRequests,
  unavailable,
  problem,
  errorKinds.revision,
  refusal,
  check,
  errorKinds.recommendation,
  field
]

function kindOfCode(code) {
  return Object.hasOwn(errorTable, code) ? errorTable[code].kind : problem
}

/**
 * What a failed response means, from its status and the codes it carries.
 * A status alone never gives "Page not found" or a field error: only a code does.
 * @param {number} status
 * @param {{ code: string }[]} errors
 * @returns {string} one of errorKinds
 */
export function classify(status, errors) {
  if (status === statusCodes.unauthorized) {
    return errorKinds.signIn
  }

  if (errors.length === 0) {
    if (status === statusCodes.tooManyRequests) {
      return errorKinds.tooManyRequests
    }
    return status >= statusCodes.internalServerError ? unavailable : problem
  }

  const kinds = new Set(errors.map(({ code }) => kindOfCode(code)))
  return precedence.find((kind) => kinds.has(kind))
}

/**
 * An error from the catalogue API, or from trying to call it. Its message is
 * fixed and holds only a code made of capital letters, numbers and
 * underscores, never a token. The API's own `detail` and `title` are left out
 * of the error altogether, because they can hold what a user typed.
 */
export class CatalogueApiError extends Error {
  /**
   * @param {object} options
   * @param {string} options.kind - one of errorKinds
   * @param {string} options.code - the first API code, or a code of the UI's own
   * @param {number} [options.status] - the HTTP status, when there was a response
   * @param {string} [options.method] - the HTTP method of the call
   * @param {object[]} [options.errors] - the API's errors, as readErrors gives them
   * @param {string[]} [options.problems] - where a response failed its checks
   */
  constructor({
    kind,
    code,
    status = 0,
    method = 'GET',
    errors = [],
    problems = []
  }) {
    super(`The catalogue API call failed (${code})`)
    this.name = 'CatalogueApiError'
    this.code = code
    this.kind = kind
    this.status = status
    this.method = method
    this.errors = errors
    this.problems = problems
  }

  /**
   * A change that may have been saved even though the UI could not read the
   * answer: it timed out, the backend failed, or the answer was not one the
   * UI could read. Pages say so, as UI-PAGES.md section 3.1 asks.
   * @returns {boolean}
   */
  get mayHaveSaved() {
    return (
      this.method !== 'GET' &&
      (this.kind === unavailable || this.kind === errorKinds.invalidResponse)
    )
  }

  /**
   * Whether any of the API's errors has this code.
   * @param {string} code
   * @returns {boolean}
   */
  hasCode(code) {
    return this.errors.some((error) => error.code === code)
  }
}

/**
 * The error for a response that was not a success.
 * @param {number} status
 * @param {string} method
 * @param {object[]} errors - from readErrors
 * @returns {CatalogueApiError}
 */
export function errorFromResponse(status, method, errors) {
  return new CatalogueApiError({
    kind: classify(status, errors),
    code: errors[0]?.code ?? `CATALOGUE_API_STATUS_${status}`,
    status,
    method,
    errors
  })
}

/**
 * The error for a response that didn't match what the UI reads.
 * @param {string} method
 * @param {string[]} [problems] - member paths that failed, never their values
 * @returns {CatalogueApiError}
 */
export function invalidResponseError(method, problems = []) {
  return new CatalogueApiError({
    kind: errorKinds.invalidResponse,
    code: 'CATALOGUE_API_INVALID_RESPONSE',
    method,
    problems
  })
}
