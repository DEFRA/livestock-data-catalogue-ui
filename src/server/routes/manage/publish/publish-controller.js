import Boom from '@hapi/boom'

import { statusCodes } from '#/server/common/constants/status-codes.js'
import {
  CatalogueApiError,
  errorKinds
} from '#/server/common/helpers/catalogue-api/errors.js'
import { relatedId } from '#/server/common/helpers/catalogue-api/json-api.js'
import { dataAssetPath } from '#/server/common/helpers/catalogue-api/path-patterns.js'
import {
  dataAssetActionDocument,
  publicationChecksDocument
} from '#/server/common/helpers/catalogue-api/response-schemas.js'
import { loadDataAssetLists } from '../../data-assets/data-asset-lists.js'
import {
  referenceNames,
  recordNames
} from '#/server/common/helpers/data-assets/names.js'
import { organisationsPath } from '#/server/common/helpers/forms/api-paths.js'
import { revisionField } from '#/server/common/helpers/forms/form-checks.js'
import { redirectTo } from '#/server/common/helpers/forms/list-pages.js'
import { logRecordSaved } from '#/server/common/helpers/logging/record-saved-event.js'
import { todayInLondon } from '#/server/common/helpers/london-date.js'
import { linksFor } from '../manage-pages.js'
import { manageAddress, manageDataAssetAddress } from '../manage-paths.js'
import { mayHaveSaved, mayNotHaveSavedPage } from '../manage-problem.js'
import { refusalPage } from '../manage-refusal.js'
import { assertCanManage, dataAssetOptions } from '../manage-route.js'
import {
  loadNames,
  readManagedDataAsset
} from '../sections/read-managed-data-asset.js'
import { sections } from '../manage-sections.js'
import { buildCheckCards } from './check-cards.js'
import { rememberPublished } from './publish-state.js'
import {
  actionsInclude,
  buildOutstandingPage,
  buildReadyPage,
  checkInclude,
  publishPath
} from './publish-view.js'

const publishedPath = 'published'
const publishView = 'manage/publish/publish'
const invalidStateChange = 'INVALID_STATE_CHANGE'
const publicationType = 'publications'
const publishAction = 'data-asset-published'
const maxLoggedMemberLength = 100
const unsafeMemberCharacters = /[^\w/.-]/g
const listNames = [
  ...new Set(
    sections
      .filter(({ isBuilt }) => isBuilt)
      .flatMap(({ summary }) => summary.listNames)
  )
]
const formFields = { revision: revisionField }

function publishAddress(identifier) {
  return manageDataAssetAddress(identifier, publishPath)
}

function logUnrecognised(request, unrecognised) {
  for (const { code, member } of unrecognised) {
    request.logger.warn(
      {
        publicationCheck: {
          code,
          member: member
            .replace(unsafeMemberCharacters, '')
            .slice(0, maxLoggedMemberLength)
        }
      },
      'A publication check is one the UI does not know'
    )
  }
}

function assertCanPublish({ data }) {
  if (data.meta?.permissions?.canPublish !== true) {
    throw Boom.notFound()
  }
}

async function readForActions(request, identifier) {
  const { body } = await readManagedDataAsset(request, {
    identifier,
    include: actionsInclude
  })
  assertCanManage(request, body)
  return body
}

async function readyPage({ request, identifier, checks, hasConflict }) {
  const client = request.catalogueApi
  const { body: document, revision } = await readManagedDataAsset(request, {
    identifier,
    include: checkInclude,
    isManagerOnly: true,
    needsRevision: true
  })
  assertCanManage(request, document)

  const [names, organisationNames, lists] = await Promise.all([
    loadNames(client, listNames),
    recordNames(client, organisationsPath),
    loadDataAssetLists(client)
  ])

  return buildReadyPage({
    document,
    revision,
    recommendations: checks.recommendations,
    hasConflict,
    cards: buildCheckCards({
      document,
      names,
      organisationNames,
      lists,
      links: linksFor(identifier),
      today: todayInLondon()
    })
  })
}

async function showChecks({
  request,
  h,
  identifier,
  document,
  statusCode = statusCodes.ok,
  isAfterRefusal = false,
  hasConflict = false
}) {
  const { body } = await request.catalogueApi.get(
    dataAssetPath(identifier, 'publication-checks'),
    { schema: publicationChecksDocument }
  )
  const checks = body.data.attributes

  if (checks.outstandingChecks.length > 0) {
    const { view: outstandingView, unrecognised } = buildOutstandingPage({
      document,
      checks: checks.outstandingChecks,
      links: linksFor(identifier)
    })
    logUnrecognised(request, unrecognised)

    return h.view(publishView, outstandingView).code(statusCode)
  }
  if (isAfterRefusal && !hasConflict) {
    return redirectTo(h, publishAddress(identifier))
  }

  const view = await readyPage({ request, identifier, checks, hasConflict })
  return h
    .view(publishView, view)
    .code(hasConflict ? statusCodes.badRequest : statusCode)
}

async function notDraftPage(request, h, identifier) {
  const document = await readForActions(request, identifier)
  const { data } = document
  const title = data.attributes.titleName
  const states = await referenceNames(request.catalogueApi, 'publicationStates')
  const state = states.get(relatedId(data, 'publicationState'))

  return refusalPage(h, {
    heading: `You cannot publish ${title}`,
    paragraphs: [
      state
        ? `Someone may have changed it since you opened the page. It is now ${state}.`
        : 'Someone may have changed it since you opened the page.'
    ],
    links: [
      { text: `Return to ${title}`, href: manageDataAssetAddress(identifier) }
    ]
  })
}

function isChecksRefusal(error) {
  return (
    error.kind === errorKinds.check ||
    (error.status === statusCodes.conflict &&
      error.errors.length > 0 &&
      error.errors.every(({ member }) => member !== undefined))
  )
}

async function refusedPage({ request, h, identifier, document, error }) {
  if (!(error instanceof CatalogueApiError)) {
    throw error
  }

  const shown = { request, h, identifier, document, isAfterRefusal: true }
  if (error.kind === errorKinds.revision) {
    return showChecks({
      ...shown,
      hasConflict: true,
      statusCode: statusCodes.conflict
    })
  }
  if (error.hasCode(invalidStateChange)) {
    return notDraftPage(request, h, identifier)
  }
  if (isChecksRefusal(error)) {
    return showChecks({ ...shown, statusCode: statusCodes.conflict })
  }
  if (mayHaveSaved(error)) {
    return mayNotHaveSavedPage(
      request,
      h,
      error,
      `Your data asset may not have been published. Return to ${document.data.attributes.titleName} and check it before you try again.`
    )
  }

  throw error
}

export const publishPageController = {
  method: 'GET',
  path: `${manageAddress}/{identifier}/${publishPath}`,
  options: dataAssetOptions(),
  async handler(request, h) {
    const { identifier } = request.params
    const document = await readForActions(request, identifier)
    assertCanPublish(document)

    return showChecks({ request, h, identifier, document })
  }
}

export const publishController = {
  method: 'POST',
  path: `${manageAddress}/{identifier}/${publishPath}`,
  options: dataAssetOptions({ form: formFields }),
  async handler(request, h) {
    const { identifier } = request.params
    const document = await readForActions(request, identifier)

    let saved
    try {
      saved = await request.catalogueApi.post(
        dataAssetPath(identifier, publicationType),
        {
          revision: Number(request.payload.revision),
          body: { data: { type: publicationType } },
          schema: dataAssetActionDocument
        }
      )
    } catch (error) {
      return refusedPage({ request, h, identifier, document, error })
    }

    logRecordSaved(request, {
      action: publishAction,
      record: {
        type: saved.body.data.type,
        id: saved.body.data.id,
        dataAsset: identifier
      }
    })
    rememberPublished(request, identifier)

    return redirectTo(h, manageDataAssetAddress(identifier, publishedPath))
  }
}
