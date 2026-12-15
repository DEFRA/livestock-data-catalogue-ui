import { errorTable } from '#/server/common/helpers/catalogue-api/errors.js'
import {
  dataAssetPath,
  uuidPattern
} from '#/server/common/helpers/catalogue-api/path-patterns.js'
import { nameFromDirectory } from '../../data-assets/data-asset-people.js'

export const section = 'responsibility'

export const assignmentsMember = 'governanceAssignments'
export const custodiansMember = 'custodians'

export const maxAssignments = 200
export const maxCustodians = 50

export const assignmentsFull = `A data asset can have up to ${maxAssignments} assignments`
export const custodiansFull = `A data asset can have up to ${maxCustodians} data custodians`

export const notListed =
  'If the person is not listed, they need to be added to the catalogue first.'
export const dateHint = 'For example, 27 3 2024'

export const roleCodes = Object.freeze({
  owner: 'DATA_OWNER',
  steward: 'DATA_STEWARD',
  custodian: 'DATA_CUSTODIAN'
})

export const roles = Object.freeze({
  [roleCodes.owner]: { name: 'data owner', heading: 'Data owner' },
  [roleCodes.steward]: { name: 'data steward', heading: 'Data steward' }
})
export const custodianRole = Object.freeze({
  name: 'data custodian',
  heading: 'Data custodian'
})

export function nameInSentence(person, fallback) {
  return nameFromDirectory(person) ?? fallback
}

export function chosenName(choices, fieldId, answers) {
  const chosen = choices[fieldId]?.find(
    ({ value }) => value === answers[fieldId]
  )
  return chosen?.text ?? 'This person'
}

export function ownerGapText(owner) {
  return errorTable.DEPRECATED_DATA_OWNER_GAP.message.replace('{owner}', owner)
}

export function deprecatedRefusals(owner) {
  return {
    DEPRECATED_NEEDS_DATA_OWNER: {
      text: errorTable.DEPRECATED_NEEDS_DATA_OWNER.message
    },
    DEPRECATED_NEEDS_DATA_STEWARD: {
      text: errorTable.DEPRECATED_NEEDS_DATA_STEWARD.message
    },
    DEPRECATED_DATA_OWNER_GAP: { text: ownerGapText(owner) }
  }
}

export function itemApiPath(identifier, collection, id) {
  if (typeof id !== 'string' || !uuidPattern.test(id)) {
    throw new TypeError('An assignment or custodian needs a UUID')
  }

  return `${dataAssetPath(identifier, collection)}/${id}`
}
