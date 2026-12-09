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

/**
 * "You cannot publish [title] yet" and "Check before you publish [title]"
 * (UI-PAGES.md section 5.10): the page lists every outstanding publication
 * check as an action, or shows what catalogue users will see and the button to
 * publish. Publishing runs every check again on the saved data, so a check that
 * fails after the page was shown brings the list back.
 *
 * The data asset is read first, and who may see the page is checked, before
 * anything else is read, so what the page also reads (the checks, the names, the
 * people) is never read for someone who doesn't manage it. It is "Page not
 * found" for them, and for a data asset the API refuses or doesn't know, on GET
 * and POST. A data asset that can't be published (it is not a draft) is "Page
 * not found" on GET only: a POST for one, which someone else may have changed
 * since the page was opened, gets the API's answer, the refusal page.
 */

const publishedPath = 'published'
const publishView = 'manage/publish/publish'
const invalidStateChange = 'INVALID_STATE_CHANGE'
const publicationType = 'publications'
const publishAction = 'data-asset-published'
// A member is only logged as the characters an address of a member has, and
// no more of them than a member can need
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

/**
 * Logs the checks the UI doesn't know, so a new backend check never hides
 * (UI-PAGES.md section 3.3). One entry for each, with the code and the member
 * as fields of their own and never in the message: the code is checked against
 * the codes' pattern by the response schema, and the member is cut down to the
 * characters of a member's address and to a length a member can need.
 */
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

/** Only a draft can be published, which the API says in the permissions */
function assertCanPublish({ data }) {
  if (data.meta?.permissions?.canPublish !== true) {
    throw Boom.notFound()
  }
}

/**
 * The data asset with its distributions, which name the actions, for someone
 * who manages it.
 */
async function readForActions(request, identifier) {
  const { body } = await readManagedDataAsset(request, {
    identifier,
    include: actionsInclude
  })
  assertCanManage(request, body)
  return body
}

/** The page of everything the data asset is, as catalogue users will see it */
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

/**
 * Shows the page for what the checks say now: the list of what is outstanding
 * or, when nothing is, what will be published and the button. After a refused
 * publication, the page nothing is outstanding on goes back to the GET page,
 * which is the one to publish from.
 * @param {object} options
 * @param {{ data: object, included?: object[] }} options.document - the data
 * asset with its distributions, read by someone who manages it
 * @param {number} [options.statusCode] - what the page is shown with
 * @param {boolean} [options.isAfterRefusal] - the publication was refused
 * @param {boolean} [options.hasConflict] - someone else changed the data asset
 * after the page was opened (412)
 */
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

/**
 * "You cannot publish [title]": the data asset isn't a draft any more, which
 * someone else may have changed since the user opened the page.
 */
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

/**
 * Whether the API refused because checks are outstanding: a 409 whose every
 * error names the member that fixes it (`meta.member`), which no other 409 does.
 * Going by the member and not the code, a check the UI doesn't know still
 * brings the list back, where it shows as its detail.
 */
function isChecksRefusal(error) {
  return (
    error.kind === errorKinds.check ||
    (error.status === statusCodes.conflict &&
      error.errors.length > 0 &&
      error.errors.every(({ member }) => member !== undefined))
  )
}

/**
 * What the API refused, as a page: the checks that are outstanding now, the
 * page again for a change someone else made first, or the data asset's state.
 * Anything else is rethrown, for the problem page.
 */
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

/**
 * Publishes a data asset with the revision the page was opened at (`If-Match`,
 * UD6). The UI never sends a publication state or an Acceptance Date: the API
 * makes it Published and sets the date (UI-PAGES.md section 3.2).
 */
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

    // Identifiers only: the change history entry that records it, and the data
    // asset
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
