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

/**
 * Finding the assignment, the custodian or the data owner that a page about
 * one of them is for, in the data asset the API sent (UI-PAGES.md section 5.6).
 * A page for something that isn't there, has ended or was withdrawn doesn't
 * exist: "Page not found". Today is the date in London.
 */

/** What the pages need included to name the people and organisations */
export const assignmentsInclude =
  'governanceAssignments,governanceAssignments.person'
export const custodiansInclude = 'custodians,custodians.organisation'

/** The role of an assignment, by the code the API uses, if the UI knows it */
export function roleOf(assignment) {
  const code = relatedId(assignment, 'governanceRole')
  return Object.hasOwn(roles, code) ? roles[code] : undefined
}

function findOpen(resources, id, today) {
  const item = resources.find((entry) => entry.id === id)
  return item && isOpenOn(item.attributes ?? {}, today) ? item : null
}

/**
 * Whether an assignment is the one "Change the data owner" ends: the data
 * owner now, with no end date.
 * @param {string} roleCode
 * @param {{ effectiveFromDate?: string, effectiveToDate?: string|null, withdrawnFlag?: boolean }} attributes
 * @param {string} today
 * @returns {boolean}
 */
export function isOwnerToChange(roleCode, attributes, today) {
  return (
    roleCode === roleCodes.owner &&
    isCurrentOn(attributes, today) &&
    (attributes.effectiveToDate ?? null) === null
  )
}

/**
 * What a page about one of the people knows of the assignment in its address.
 * @param {{ data: object, included: Map<string, object>, params: object }} details
 * @param {string} today
 * @returns {{ role: { name: string }, name: string, startDate: string|undefined }}
 */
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

/**
 * What a page about one of the data custodians knows of the one in its address.
 * @param {{ data: object, included: Map<string, object>, params: object }} details
 * @param {string} today
 * @returns {{ role: { name: string }, name: string, startDate: string|undefined }}
 */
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

/**
 * The data owner that "Change the data owner" ends, who the page is about.
 * Without one the page doesn't exist: a change needs someone to end (REG-FR-088).
 * @param {{ data: object, included: Map<string, object> }} details
 * @param {string} today
 * @returns {{ name: string, startDate: string|undefined }}
 */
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
