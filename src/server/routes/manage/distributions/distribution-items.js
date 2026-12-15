import { findRecordInDataAsset } from '../questions/record-in-data-asset.js'

export function findDistribution(details) {
  return findRecordInDataAsset(details, {
    member: 'distributions',
    parameter: 'distributionId',
    what: 'a distribution'
  })
}

export function nameOf(distribution) {
  return distribution.attributes?.name ?? 'this distribution'
}
