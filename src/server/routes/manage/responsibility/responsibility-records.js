import {
  relatedResource,
  relatedResources,
  relatedId
} from '#/server/common/helpers/catalogue-api/json-api.js'
import {
  describeContact,
  nameNotAvailable
} from '../../data-assets/data-asset-people.js'
import { roleOf } from './responsibility-items.js'
import { custodianRole, roleCodes } from './responsibility-words.js'

/**
 * Everyone and every organisation that is, was or will be responsible for a
 * data asset, from what the API sent a manager (UI-PAGES.md section 5.6):
 * assignments of people as data owners and data stewards, and data custodians
 * that are organisations, each as one record the summary can show. A manager's
 * answer holds those that ended, haven't started and were withdrawn too, and
 * the summary shows each in its place.
 */

export const kinds = Object.freeze({
  assignment: 'assignment',
  custodian: 'custodian'
})

/**
 * @typedef {object} Responsible
 * @property {'assignment'|'custodian'} kind
 * @property {string} id - the assignment's or the custodian's own ID
 * @property {{ name: string, heading: string }} role
 * @property {string} roleCode - `DATA_OWNER`, `DATA_STEWARD` or `DATA_CUSTODIAN`
 * @property {string} name - the person's name, or the organisation's
 * @property {{ organisationName?: string, emailAddress?: string, emailHref?: string }} [contact]
 * - for a person
 * @property {object} attributes - the dates and `withdrawnFlag`
 */

const custodianCode = roleCodes.custodian

function assignmentOf(assignment, { included, organisationNames }) {
  const role = roleOf(assignment)
  if (!role) {
    // A role the UI doesn't know is shown nowhere, rather than as a guess
    return null
  }

  const person = relatedResource(assignment, 'person', included)
  const contact = person
    ? describeContact(
        person,
        organisationNames.get(relatedId(person, 'organisation'))
      )
    : { name: nameNotAvailable }

  return {
    kind: kinds.assignment,
    id: assignment.id,
    role,
    roleCode: relatedId(assignment, 'governanceRole'),
    name: contact.name,
    contact,
    attributes: assignment.attributes ?? {}
  }
}

function custodianOf(custodian, { included }) {
  const organisation = relatedResource(custodian, 'organisation', included)

  return {
    kind: kinds.custodian,
    id: custodian.id,
    role: custodianRole,
    roleCode: custodianCode,
    name: organisation?.attributes?.name ?? nameNotAvailable,
    attributes: custodian.attributes ?? {}
  }
}

/**
 * @param {object} options
 * @param {object} options.data - the data asset
 * @param {Map<string, object>} options.included - from `indexIncluded`
 * @param {Map<string, string>} options.organisationNames - by ID
 * @returns {Responsible[]} assignments, then custodians, in the API's order
 */
export function collectResponsible({ data, included, organisationNames }) {
  const context = { included, organisationNames }

  return [
    ...relatedResources(data, 'governanceAssignments', included)
      .map((assignment) => assignmentOf(assignment, context))
      .filter((record) => record !== null),
    ...relatedResources(data, 'custodians', included).map((custodian) =>
      custodianOf(custodian, context)
    )
  ]
}
