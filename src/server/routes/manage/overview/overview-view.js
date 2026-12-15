import {
  relatedId,
  relatedResources,
  indexIncluded
} from '#/server/common/helpers/catalogue-api/json-api.js'
import { formatCalendarDate } from '#/server/common/helpers/format-values.js'
import { isCurrentOn } from '#/server/common/helpers/london-date.js'
import { manageAddress } from '../manage-paths.js'
import { sections } from '../manage-sections.js'
import {
  publicationStates,
  publicationStateTag
} from '#/server/common/helpers/data-assets/publication-state-tag.js'
import { buildManageActions } from './overview-actions.js'
import { taskStatuses } from './task-list.js'

const { draft, published, deprecated, retired } = publicationStates
const dataOwnerRole = 'DATA_OWNER'
const publishGroup = 'Publish'
const notProvided = 'Not provided'
const cannotStartYet = 'Cannot start yet'

const draftOwnerInset =
  'You need a data owner before you can publish this data asset. Ask a catalogue administrator to add one.'
const publishedWarning =
  'Some changes will take this data asset out of the catalogue until you publish it again. Each question tells you if it will.'
const deprecatedParagraphs = [
  'This data asset is deprecated. Catalogue users can still find it, with a label saying it is being replaced.',
  'You can still change it. It stays deprecated, and catalogue users see your changes straight away. You cannot publish it again, but you can retire it.'
]

function hasCurrentDataOwner(document, today) {
  return relatedResources(
    document.data,
    'governanceAssignments',
    indexIncluded(document)
  ).some(
    (assignment) =>
      relatedId(assignment, 'governanceRole') === dataOwnerRole &&
      isCurrentOn(assignment.attributes ?? {}, today)
  )
}

function draftIntro({ progress, document, permissions, today }) {
  const needsDataOwner =
    permissions.canAssignRoles !== true && !hasCurrentDataOwner(document, today)

  return {
    paragraphs: [
      'You can publish this data asset when every required section is complete.',
      `You have completed ${progress.completedCount} of ${progress.requiredCount} required sections.`
    ],
    inset: needsDataOwner ? draftOwnerInset : null
  }
}

function retiredIntro({ document }) {
  const deleted = formatCalendarDate(document.data.attributes.deletionDate)

  return {
    paragraphs: [
      'This data asset is retired. It cannot be changed or published again.',
      ...(deleted ? [`Its data was deleted on ${deleted}.`] : [])
    ]
  }
}

const introByState = new Map([
  [draft, draftIntro],
  [published, () => ({ warning: publishedWarning })],
  [deprecated, () => ({ paragraphs: deprecatedParagraphs })],
  [retired, retiredIntro]
])

function taskStatus(status) {
  if (status === taskStatuses.completed) {
    return { text: status }
  }

  return {
    tag: {
      text: status,
      classes:
        status === taskStatuses.inProgress
          ? 'govuk-tag--light-blue'
          : 'govuk-tag--blue'
    }
  }
}

function taskItem(section, status, links) {
  const href = links(section.path)

  return {
    title: { text: section.title },
    ...(section.isOptional ? { hint: { text: 'Optional' } } : {}),
    ...(href ? { href } : {}),
    status: taskStatus(status)
  }
}

function publishItem({ progress, links }) {
  const href = links('publish')
  const isReady = progress.completedCount === progress.requiredCount

  return {
    title: { text: 'Check and publish' },
    ...(isReady && href ? { href } : {}),
    status: isReady
      ? taskStatus(taskStatuses.notStarted)
      : {
          text: cannotStartYet,
          classes: 'govuk-task-list__status--cannot-start-yet'
        }
  }
}

function idPrefixOf(heading) {
  return heading.toLowerCase().replaceAll(' ', '-')
}

function buildTaskGroups({ progress, state, links }) {
  const groups = new Map()

  for (const section of sections) {
    const items = groups.get(section.group) ?? []
    items.push(taskItem(section, progress.statuses.get(section.path), links))
    groups.set(section.group, items)
  }
  if (state === draft) {
    groups.set(publishGroup, [publishItem({ progress, links })])
  }

  return [...groups].map(([heading, items]) => ({
    heading,
    idPrefix: idPrefixOf(heading),
    items
  }))
}

export function buildOverviewPage({
  document,
  progress,
  names,
  links,
  today,
  message,
  draftAgain
}) {
  const { data } = document
  const state = relatedId(data, 'publicationState')
  const permissions = data.meta?.permissions ?? {}
  const intro = introByState.get(state)?.({
    progress,
    document,
    permissions,
    today
  })

  return {
    pageTitle: `Manage ${data.attributes.titleName}`,
    message,
    draftAgain,
    backHref: manageAddress,
    identifier: data.id,
    title: data.attributes.titleName,
    stateTag: publicationStateTag(state, names.publicationStates),
    lifecycleName:
      names.lifecycleStates.get(relatedId(data, 'lifecycleState')) ??
      notProvided,
    paragraphs: intro?.paragraphs ?? [],
    warning: intro?.warning ?? null,
    inset: intro?.inset ?? null,
    taskGroups: buildTaskGroups({ progress, state, links }),
    actions: buildManageActions({
      state,
      identifier: data.id,
      permissions,
      links
    })
  }
}
