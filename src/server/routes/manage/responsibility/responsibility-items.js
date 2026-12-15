import Boom from '@hapi/boom'

import {
  relatedId,
  relatedResource,
  relatedResources
} from '#/server/common/helpers/catalogue-api/json-api.js'
import { isCurrentOn, isOpenOn } from '#/server/common/helpers/london-date.js'
import {
  custodianRole,
  nameInSentence,
  roleCodes,
  roles
} from './responsibility-words.js'

export const assignmentsInclude =
  'governanceAssignments,governanceAssignments.person'
export const custodiansInclude = 'custodians,custodians.organisation'

export function roleOf(assignment) {
  const code = relatedId(assignment, 'governanceRole')
  return Object.hasOwn(roles, code) ? roles[code] : undefined
}

function findOpen(resources, id, today) {
  const item = resources.find((entry) => entry.id === id)
  return item && isOpenOn(item.attributes ?? {}, today) ? item : null
}

export function isOwnerToChange(roleCode, attributes, today) {
  return (
    roleCode === roleCodes.owner &&
    isCurrentOn(attributes, today) &&
    (attributes.effectiveToDate ?? null) === null
  )
}

export function openAssignment({ data, included, params }, today) {
  const assignment = findOpen(
    relatedResources(data, 'governanceAssignments', included),
    params.assignmentId,
    today
  )
  const role = assignment ? roleOf(assignment) : undefined
  if (!role) {
    throw Boom.notFound()
  }

  return {
    role,
    name: nameInSentence(
      relatedResource(assignment, 'person', included),
      'this person'
    ),
    startDate: assignment.attributes?.effectiveFromDate
  }
}

export function openCustodian({ data, included, params }, today) {
  const custodian = findOpen(
    relatedResources(data, 'custodians', included),
    params.custodianId,
    today
  )
  if (!custodian) {
    throw Boom.notFound()
  }

  const organisation = relatedResource(custodian, 'organisation', included)
  return {
    role: custodianRole,
    name: organisation?.attributes?.name ?? 'this organisation',
    startDate: custodian.attributes?.effectiveFromDate
  }
}

export function currentOwner({ data, included }, today) {
  const owner = relatedResources(data, 'governanceAssignments', included).find(
    (assignment) =>
      isOwnerToChange(
        relatedId(assignment, 'governanceRole'),
        assignment.attributes ?? {},
        today
      )
  )
  if (!owner) {
    throw Boom.notFound()
  }

  return {
    name: nameInSentence(
      relatedResource(owner, 'person', included),
      'the current data owner'
    ),
    startDate: owner.attributes?.effectiveFromDate
  }
}
