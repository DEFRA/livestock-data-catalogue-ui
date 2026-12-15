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

export const kinds = Object.freeze({
  assignment: 'assignment',
  custodian: 'custodian'
})

const custodianCode = roleCodes.custodian

function assignmentOf(assignment, { included, organisationNames }) {
  const role = roleOf(assignment)
  if (!role) {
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
