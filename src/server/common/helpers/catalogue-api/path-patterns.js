import Joi from 'joi'

import { CatalogueApiError, errorKinds } from './errors.js'

/**
 * The patterns for every ID that is put into an API path, in one place.
 *
 * Rule for every page: an ID from the address, a form or the API goes into a
 * path only after it matches the one pattern for what it is, and never raw
 * from `request.params`. Validate the route's params with the Joi schemas
 * below, so the handler only ever sees an ID that matches, and build the path
 * with `dataAssetPath` or `recordPath`, which check again. The patterns are the
 * ones in the backend's OpenAPI document, and a test compares them.
 */

/** A data asset's identifier: "DA" and 5 characters from 1-9 and A-Z but I and L */
export const dataAssetIdentifierPattern = /^DA[1-9A-HJKM-Z]{5}$/
/** An internal ID: a UUID in lower case */
export const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
/** A reference value's code: capital letters and digits joined by _ or - */
export const referenceCodePattern = /^[A-Z0-9]+([_-][A-Z0-9]+)*$/
export const maxReferenceCodeLength = 50
/** A fixed part of a path that the code writes, such as distributions */
const fixedSegmentPattern = /^[a-z]+(?:-[a-z]+)*$/

const dataAssetsPath = '/v1/data-assets'

/** For a route's `validate.params`: a data asset's identifier */
export const dataAssetIdentifierSchema = Joi.string()
  .pattern(dataAssetIdentifierPattern)
  .required()

/** For a route's `validate.params`: the ID of a record inside the catalogue */
export const uuidSchema = Joi.string().pattern(uuidPattern).required()

/** For a route's `validate.params`: a reference value's code */
export const referenceCodeSchema = Joi.string()
  .max(maxReferenceCodeLength)
  .pattern(referenceCodePattern)
  .required()

function invalidPath() {
  return new CatalogueApiError({
    kind: errorKinds.problem,
    code: 'CATALOGUE_API_INVALID_PATH'
  })
}

function checked(value, pattern) {
  if (typeof value !== 'string' || !pattern.test(value)) {
    throw invalidPath()
  }
  return value
}

function fixedSegments(segments) {
  return segments.map((segment) => checked(segment, fixedSegmentPattern))
}

/**
 * The path of a data asset, or of a part of it: a distribution list, its
 * publications and so on.
 * @param {string} identifier - a data asset identifier
 * @param {...string} segments - fixed parts the code writes, such as
 * 'distributions', never user input
 * @returns {string} for example /v1/data-assets/DA11111/distributions
 */
export function dataAssetPath(identifier, ...segments) {
  return [
    dataAssetsPath,
    checked(identifier, dataAssetIdentifierPattern),
    ...fixedSegments(segments)
  ].join('/')
}

/**
 * The path of a record inside a data asset that is addressed by its ID, such as
 * one of its distributions.
 * @param {string} identifier - a data asset identifier
 * @param {string} collection - a fixed collection name the code writes, such as
 * 'distributions'
 * @param {string} id - the record's UUID, from a validated address
 * @returns {string} for example
 * /v1/data-assets/DA11111/distributions/00000000-0000-4000-8000-000000000601
 */
export function dataAssetItemPath(identifier, collection, id) {
  return [dataAssetPath(identifier, collection), checked(id, uuidPattern)].join(
    '/'
  )
}

/**
 * The path of a record in a collection, such as an organisation, a person or a
 * delivery group, or of a part of it.
 * @param {string} collection - a fixed collection name the code writes, such
 * as 'organisations'
 * @param {string} id - the record's UUID
 * @param {...string} segments - fixed parts the code writes
 * @returns {string} for example /v1/organisations/00000000-0000-4000-8000-000000000001
 */
export function recordPath(collection, id, ...segments) {
  return [
    '/v1',
    ...fixedSegments([collection]),
    checked(id, uuidPattern),
    ...fixedSegments(segments)
  ].join('/')
}
