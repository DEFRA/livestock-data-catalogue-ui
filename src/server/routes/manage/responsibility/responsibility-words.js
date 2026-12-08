import { errorTable } from '#/server/common/helpers/catalogue-api/errors.js'
import {
  dataAssetPath,
  uuidPattern
} from '#/server/common/helpers/catalogue-api/path-patterns.js'
import { nameFromDirectory } from '../../data-assets/data-asset-people.js'

/**
 * The words and the addresses the pages about who is responsible share
 * (UI-PAGES.md section 5.6). The wording is for the designer (UQ8).
 */

export const section = 'responsibility'

/** The members of a data asset that these pages change, all material (UD15) */
export const assignmentsMember = 'governanceAssignments'
export const custodiansMember = 'custodians'

/**
 * The most a data asset can have of each, from the data model (BQ6, section 6)
 * and the contract, which gives the same words. A test compares them.
 */
export const maxAssignments = 200
export const maxCustodians = 50

export const assignmentsFull = `A data asset can have up to ${maxAssignments} assignments`
export const custodiansFull = `A data asset can have up to ${maxCustodians} data custodians`

export const notListed =
  'If the person is not listed, they need to be added to the catalogue first.'
export const dateHint = 'For example, 27 3 2024'

/** The codes of the roles, as the API names them */
export const roleCodes = Object.freeze({
  owner: 'DATA_OWNER',
  steward: 'DATA_STEWARD',
  custodian: 'DATA_CUSTODIAN'
})

/** The roles a person can have, by the code the API uses */
export const roles = Object.freeze({
  [roleCodes.owner]: { name: 'data owner', heading: 'Data owner' },
  [roleCodes.steward]: { name: 'data steward', heading: 'Data steward' }
})
export const custodianRole = Object.freeze({
  name: 'data custodian',
  heading: 'Data custodian'
})

/**
 * What a person is called in a sentence of the page: their name, or the
 * fallback when the directory could not give it.
 * @param {object} person - an included `people` resource
 * @param {string} fallback
 * @returns {string}
 */
export function nameInSentence(person, fallback) {
  return nameFromDirectory(person) ?? fallback
}

/**
 * The name of the person or organisation the user chose, from what the page
 * offered, for the words of an error that names them.
 * @param {Record<string, object[]>} choices - what each question offered
 * @param {string} fieldId
 * @param {Record<string, unknown>} answers
 * @returns {string}
 */
export function chosenName(choices, fieldId, answers) {
  const chosen = choices[fieldId]?.find(
    ({ value }) => value === answers[fieldId]
  )
  return chosen?.text ?? 'This person'
}

/**
 * The words of the refusal when a new data owner doesn't start the day after
 * the current one stops, on a deprecated data asset (BQ26).
 * @param {string} owner - who the current data owner is
 * @returns {string}
 */
export function ownerGapText(owner) {
  return errorTable.DEPRECATED_DATA_OWNER_GAP.message.replace('{owner}', owner)
}

/**
 * The words of the 3 refusals on a deprecated data asset (BQ26), which the
 * API gives with no member at fault, so they go on a field of the page.
 * @param {string} owner - who the data owner is, for the refusal that names
 * them
 * @returns {Record<string, { text: string }>}
 */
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

/**
 * The API path of an assignment or a custodian, which are addressed by ID.
 * @param {string} identifier - a data asset's identifier
 * @param {'governance-assignments'|'custodians'} collection
 * @param {string} id - a UUID, which is checked again here
 * @returns {string}
 */
export function itemApiPath(identifier, collection, id) {
  if (typeof id !== 'string' || !uuidPattern.test(id)) {
    throw new TypeError('An assignment or custodian needs a UUID')
  }

  return `${dataAssetPath(identifier, collection)}/${id}`
}
