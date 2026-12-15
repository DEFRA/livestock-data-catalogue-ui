import {
  relatedId,
  relatedIds
} from '#/server/common/helpers/catalogue-api/json-api.js'
import { sectionForMember, sections } from '../manage-sections.js'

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
