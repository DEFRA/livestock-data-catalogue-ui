import {
  relatedId,
  relatedIds
} from '#/server/common/helpers/catalogue-api/json-api.js'
import { sectionForMember, sections } from '../manage-sections.js'

/**
 * The status of each task on the overview (UI-PAGES.md section 5.3, UD20),
 * worked out from the API's publication checks, with no "Have you completed
 * this section?" question (the Complete multiple tasks pattern doesn't ask it):
 * - "Completed" when no outstanding check's `member` belongs to the section
 * - "In progress" when checks are outstanding and the section has some answers
 * - "Not yet started" when checks are outstanding and it has none
 * An optional section is "Completed" when it has anything in it, and
 * otherwise "Not yet started".
 */

export const taskStatuses = Object.freeze({
  completed: 'Completed',
  inProgress: 'In progress',
  notStarted: 'Not yet started'
})

function hasAttribute(data, name) {
  const value = data.attributes?.[name]
  return value !== undefined && value !== null && value !== ''
}

function hasRelationship(data, name) {
  return relatedId(data, name) !== null || relatedIds(data, name).length > 0
}

function isStarted(section, data) {
  return (
    section.attributes.some((name) => hasAttribute(data, name)) ||
    section.relationships.some((name) => hasRelationship(data, name))
  )
}

function statusOf(section, { data, outstanding }) {
  const started = isStarted(section, data)

  if (outstanding.has(section.path)) {
    return started ? taskStatuses.inProgress : taskStatuses.notStarted
  }

  return section.isOptional && !started
    ? taskStatuses.notStarted
    : taskStatuses.completed
}

/**
 * @param {object} data - the data asset, as the API sent it
 * @param {{ code: string, member: string }[]} outstandingChecks - from the
 * publication checks
 * @returns {{
 *   statuses: Map<string, string>,
 *   requiredCount: number,
 *   completedCount: number,
 *   unrecognised: { code: string, member: string }[]
 * }} each section's status by its path, how many required sections there are
 * and how many are completed, and the checks that name a member the UI
 * doesn't know, which no section shows
 */
export function workOutTaskStatuses(data, outstandingChecks) {
  const outstanding = new Set()
  const unrecognised = []

  for (const check of outstandingChecks) {
    const section = sectionForMember(check.member)
    if (section) {
      outstanding.add(section.path)
    } else {
      unrecognised.push(check)
    }
  }

  const statuses = new Map(
    sections.map((section) => [
      section.path,
      statusOf(section, { data, outstanding })
    ])
  )
  const required = sections.filter(({ isOptional }) => !isOptional)

  return {
    statuses,
    requiredCount: required.length,
    completedCount: required.filter(
      ({ path }) => statuses.get(path) === taskStatuses.completed
    ).length,
    unrecognised
  }
}
