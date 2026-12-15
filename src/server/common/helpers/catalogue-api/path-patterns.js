import Joi from 'joi'

import { CatalogueApiError, errorKinds } from './errors.js'

export const dataAssetIdentifierPattern = /^DA[1-9A-HJKM-Z]{5}$/
export const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
export const referenceCodePattern = /^[A-Z0-9]+([_-][A-Z0-9]+)*$/
export const maxReferenceCodeLength = 50
const fixedSegmentPattern = /^[a-z]+(?:-[a-z]+)*$/

const dataAssetsPath = '/v1/data-assets'

export const dataAssetIdentifierSchema = Joi.string()
  .pattern(dataAssetIdentifierPattern)
  .required()

export const uuidSchema = Joi.string().pattern(uuidPattern).required()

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

export function dataAssetPath(identifier, ...segments) {
  return [
    dataAssetsPath,
    checked(identifier, dataAssetIdentifierPattern),
    ...fixedSegments(segments)
  ].join('/')
}

export function dataAssetItemPath(identifier, collection, id) {
  return [dataAssetPath(identifier, collection), checked(id, uuidPattern)].join(
    '/'
  )
}

export function recordPath(collection, id, ...segments) {
  return [
    '/v1',
    ...fixedSegments([collection]),
    checked(id, uuidPattern),
    ...fixedSegments(segments)
  ].join('/')
}
