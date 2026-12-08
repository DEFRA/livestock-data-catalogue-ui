import Boom from '@hapi/boom'
import Joi from 'joi'

import { statusCodes } from '#/server/common/constants/status-codes.js'
import {
  CatalogueApiError,
  errorKinds
} from '#/server/common/helpers/catalogue-api/errors.js'
import { formErrorsFrom } from '#/server/common/helpers/catalogue-api/form-errors.js'
import { indexIncluded } from '#/server/common/helpers/catalogue-api/json-api.js'
import { uuidSchema } from '#/server/common/helpers/catalogue-api/path-patterns.js'
import { publicationStates } from '#/server/common/helpers/data-assets/publication-state-tag.js'
import { redirectTo } from '#/server/common/helpers/forms/list-pages.js'
import { signInWithoutQueryPlugin } from '#/server/common/helpers/route-options.js'
import { logRecordSaved } from '#/server/common/helpers/logging/record-saved-event.js'
import { linksFor } from '../manage-pages.js'
import { manageAddress } from '../manage-paths.js'
import { rememberDraftAgain } from '../manage-message.js'
import { mayHaveSaved, mayNotHaveSavedPage } from '../manage-problem.js'
import { assignRolesOptions, dataAssetOptions } from '../manage-route.js'
import { kindOf } from './fields/field-kinds.js'
import {
  addingYes,
  flowOf,
  nextTo,
  questionAddress,
  returnToPublish,
  stepAddress
} from './question-address.js'
import {
  apiFieldsOf,
  checkAnswers,
  formRulesOf,
  saveDocument,
  saveTargetOf,
  savedValuesOf
} from './question-answers.js'
import {
  assertCanUse,
  contextFrom,
  readDataAsset,
  readQuestionContext,
  resolveQuestion
} from './question-context.js'
import {
  conflictErrorsOf,
  mustStayCompleteErrors,
  pageErrorsOf,
  refusalPageFor,
  retiredPage
} from './question-failures.js'
import { buildQuestionView, searchErrorsOf } from './question-view.js'

const retiredIsReadOnly = 'RETIRED_IS_READ_ONLY'
const mustStayComplete = 'DEPRECATED_MUST_STAY_COMPLETE'
const returnQuery = Joi.object({
  return: Joi.string().valid(returnToPublish),
  adding: Joi.string().valid(addingYes)
})
// A part of a page's address that is an ID in the data asset, such as
// {assignmentId}, which is checked as a UUID before anything else
const addressParameterPattern = /\{(\w{1,32})\}/g

/**
 * The checks of an address's query: where the user came from and whether they
 * are adding, and for a page that has a search, the search words.
 */
function queryOf(definition) {
  return definition.search
    ? returnQuery.keys(definition.search.query)
    : returnQuery
}

/**
 * The user has to start again at an earlier page, because what the page needs
 * from it is not kept (their session ended, or they came to the page directly).
 */
function startAgain(h, identifier, question) {
  return redirectTo(
    h,
    questionAddress(identifier, { path: question.startAgainAt })
  )
}

/**
 * Where a page that has nothing to ask leads instead (its `skipTo`, a step), such
 * as the choice of an information asset when there are none: straight on to the
 * page that adds one. Nothing when the page has something to ask, or the step's
 * page isn't built.
 */
function skipAddress(request, question, context) {
  const step = question.skipTo?.(context)
  return step
    ? stepAddress(step, {
        links: linksFor(context.identifier),
        flow: flowOf(request.query, question)
      })
    : null
}

function showForm(h, view, hasErrors) {
  const response = h.view('manage/form', view)
  return hasErrors ? response.code(statusCodes.badRequest) : response
}

/**
 * A page for an action says which `meta.permissions` flag lets the user take it
 * (`requiredPermission`, such as `canDeprecate`): without it the page is "Page
 * not found" when opened. A save is not checked here, because the data asset
 * may have changed since the page was opened, and the API's answer says why
 * (a refusal page).
 */
function assertAllowed({ requiredPermission }, { data }) {
  if (
    requiredPermission &&
    data.meta?.permissions?.[requiredPermission] !== true
  ) {
    throw Boom.notFound()
  }
}

function isAdministrator(request) {
  return request.app.userCapabilities?.canAdministerCatalogue === true
}

/**
 * What every view of the page has in common, so each only says what differs.
 * @param {import('@hapi/hapi').Request} request
 * @param {object} question
 * @param {import('./question-address.js').Flow} flow - how the user came to
 * the page
 */
function viewMaker(request, question, flow) {
  return (context, { values, formErrors = null, revision }) =>
    buildQuestionView({
      question,
      context,
      values,
      formErrors,
      flow,
      params: request.params,
      revision,
      isAdministrator: isAdministrator(request),
      links: linksFor(context.identifier)
    })
}

/**
 * Finds or adds what the answers need (the keywords), then saves them with the
 * revision the user opened the page at (`If-Match`, UD6): a change to the data
 * asset, or to something inside it. A removal sends no document. A page that
 * saves in 2 calls says what the second is.
 */
async function saveAnswers({ request, question, context, answers }) {
  const client = request.catalogueApi
  const prepared = Object.fromEntries(
    await Promise.all(
      question.fields.map(async (field) => {
        const kind = kindOf(field)
        const value = answers[field.id]
        return [
          field.id,
          kind.prepare
            ? await kind.prepare(field, value, {
                client,
                data: context.data,
                included: context.included
              })
            : value
        ]
      })
    )
  )
  const target = saveTargetOf(question, context.identifier)
  const revision = Number(request.payload.revision)
  const options = {
    // A record in a list of its own has no revision to check
    revision: target.isOutsideDataAsset ? undefined : revision,
    schema: target.schema
  }
  const saved =
    target.method === 'delete'
      ? await client.delete(target.path, options)
      : await client[target.method](target.path, {
          ...options,
          body: saveDocument(question, target, prepared)
        })

  return target.afterSave
    ? target.afterSave({ client, revision, saved })
    : saved
}

/**
 * The page again with errors, status 400, and what the user typed kept. It
 * carries the revision the page was opened at, unless the data asset has a
 * newer one (a change someone else made first).
 */
function errorsPage({ h, request, makeView }, context, formErrors, revision) {
  const view = makeView(context, {
    values: request.payload,
    formErrors,
    revision: revision ?? Number(request.payload.revision)
  })
  return showForm(h, view, true)
}

/**
 * The page again, because someone else changed the data asset first (412).
 * The page is made again from the data asset as it is now, because what it
 * says (a person's name) may have changed, and it doesn't exist for a data
 * asset that no longer has what it is about.
 */
async function conflictPage(failure) {
  const { request, definition, context } = failure
  const { document, revision } = await readDataAsset(
    request.catalogueApi,
    context.identifier,
    definition.include
  )
  // The permissions may have changed since the page was opened, and the saved
  // answers are only for someone who may use the page
  assertCanUse(request, definition, document)
  const question = resolveQuestion(definition, {
    data: document.data,
    included: indexIncluded(document),
    params: request.params,
    request
  })
  const fresh = contextFrom({
    identifier: context.identifier,
    document,
    revision,
    choices: context.choices,
    search: context.search
  })
  const formErrors = conflictErrorsOf({
    question,
    posted: request.payload,
    fresh
  })

  return errorsPage(failure, fresh, formErrors, revision)
}

/**
 * The errors to show on the page's fields for what the API refused, or null
 * when it refused for another reason.
 */
function fieldErrorsFor({ error, question, context, answers }) {
  if (error.hasCode(mustStayComplete)) {
    return mustStayCompleteErrors(question)
  }

  return (
    pageErrorsOf(error, question, { answers, choices: context.choices }) ??
    formErrorsFrom(error, apiFieldsOf(question, context.data, answers))
  )
}

/**
 * What to show when the API didn't save the answer: a field error, someone
 * else's change (412), a refusal, or the problem page. A code nobody planned
 * for is rethrown, so the user sees the problem page and it is logged as a
 * defect in the UI (UD7).
 */
async function refusedPage(failure) {
  const { error, request, h, question, context } = failure
  if (!(error instanceof CatalogueApiError)) {
    throw error
  }

  // The first of 2 calls saved something even though the second was refused
  if (error.savedRecord) {
    logSaved(request, question, context.identifier, error.savedRecord)
  }
  if (error.kind === errorKinds.revision) {
    return conflictPage(failure)
  }
  if (error.hasCode(retiredIsReadOnly)) {
    return retiredPage(h, context)
  }

  // A refusal the page explains as a page comes before one that is a message
  // on a field, because the same code can be either (removing the only
  // distribution of a deprecated data asset, and changing one)
  const refusal = await refusalPageFor(
    h,
    error,
    question,
    context,
    flowOf(request.payload, question),
    request.catalogueApi
  )
  if (refusal) {
    return refusal
  }

  const formErrors = fieldErrorsFor(failure)
  if (formErrors) {
    return errorsPage(failure, context, formErrors)
  }
  if (mayHaveSaved(error)) {
    return mayNotHaveSavedPage(
      request,
      h,
      error,
      `Your answer may not have been saved. Return to ${context.title} and check it before you try again.`
    )
  }

  throw error
}

function pageRoute(definition, path) {
  return {
    method: 'GET',
    path,
    options: routeOptions(definition, { query: queryOf(definition) }),
    async handler(request, h) {
      const { question, context } = await readQuestionContext(
        request,
        definition
      )
      if (context.state === publicationStates.retired) {
        // Nothing can change, so there is nothing to ask (UI-PAGES.md section 5)
        throw Boom.notFound()
      }
      assertAllowed(question, context)
      if (question.startAgainAt) {
        return startAgain(h, context.identifier, question)
      }
      const skipped = skipAddress(request, question, context)
      if (skipped) {
        return redirectTo(h, skipped)
      }

      const makeView = viewMaker(
        request,
        question,
        flowOf(request.query, question)
      )
      // A search the user made wrongly is shown as an error, with no results
      const formErrors = searchErrorsOf(context)
      return showForm(
        h,
        makeView(context, {
          values: savedValuesOf(question, context),
          formErrors,
          revision: context.revision
        }),
        formErrors !== null
      )
    }
  }
}

/**
 * Logs that something was saved: identifiers only, the record's type and ID and
 * the data asset's identifier, never a name, an email address or a date that
 * was typed.
 * @param {import('@hapi/hapi').Request} request
 * @param {{ savedAction?: string }} question
 * @param {string} identifier - the data asset's
 * @param {{ type: string, id: string }} record
 */
function logSaved(request, question, identifier, record) {
  if (question.savedAction) {
    logRecordSaved(request, {
      action: question.savedAction,
      record: { type: record.type, id: record.id, dataAsset: identifier }
    })
  }
}

/**
 * Where a save leads, after leaving the "draft again" notice for the page when
 * the API says the change sent a published data asset back to Draft. Deleting
 * answers 204, with no body, and an action's page has its own `afterSaved` to
 * say what it did (the outcome page shows it).
 */
function finishSave({ request, h, question, context, answers }, saved) {
  const { body } = saved
  // What was saved is what the page says it saved (the data service that was
  // added, for a page that also links a distribution to it), or the API's
  // record, or, for a removal, which has none, the one the page removed
  logSaved(
    request,
    question,
    context.identifier,
    saved.savedRecord ??
      body?.data ??
      saveTargetOf(question, context.identifier)
  )
  // What the page kept for a later page is no longer needed
  question.forget?.(request)
  question.afterSaved?.({ request, context, answers })
  if (body?.meta?.returnedToDraft) {
    // A change to the title says the new one. Others change something inside
    // the data asset, so the title is the one the page was opened at
    rememberDraftAgain(
      request,
      body.data?.attributes?.titleName ?? context.title
    )
  }

  return redirectTo(
    h,
    whereNext({ request, question, context, answers, saved })
  )
}

/**
 * Where a save leads: the next step of a page that has steps, or the section
 * summary, or "Check before you publish".
 */
function whereNext({ request, question, context, answers, saved }) {
  const { identifier } = context

  return nextTo({
    identifier,
    question,
    flow: flowOf(request.payload, question),
    params: request.params,
    answers,
    saved: saved?.body,
    links: linksFor(identifier)
  })
}

async function saveQuestion(definition, request, h) {
  const { question, context } = await readQuestionContext(request, definition)
  if (context.state === publicationStates.retired) {
    return retiredPage(h, context)
  }
  if (question.startAgainAt) {
    return startAgain(h, context.identifier, question)
  }

  const makeView = viewMaker(
    request,
    question,
    flowOf(request.payload, question)
  )
  const page = { request, h, definition, question, context, makeView }
  const { answers, formErrors } = checkAnswers(
    question,
    request.payload,
    context.choices
  )
  if (formErrors) {
    return errorsPage(page, context, formErrors)
  }
  // A page that saves nothing yet keeps its answers for a later page
  question.keep?.(request, answers)
  if (question.isSaveNeeded?.(answers) === false) {
    // The user answered that nothing should change, such as "No" to
    // withdrawing someone, or chose to add a data service first
    return redirectTo(h, whereNext({ request, question, context, answers }))
  }

  let saved
  try {
    saved = await saveAnswers({ request, question, context, answers })
  } catch (error) {
    return refusedPage({ ...page, error, answers })
  }

  return finishSave({ ...page, answers }, saved)
}

function saveRoute(definition, path) {
  return {
    method: 'POST',
    path,
    options: routeOptions(definition, { form: formRulesOf(definition) }),
    handler: (request, h) => saveQuestion(definition, request, h)
  }
}

/**
 * The options of a page's routes: who may use them, and how the address and
 * the form are checked. The IDs in the address (an assignment's, a
 * custodian's) are UUIDs.
 */
function routeOptions(definition, checks) {
  const params = Object.fromEntries(
    [...definition.path.matchAll(addressParameterPattern)].map(([, name]) => [
      name,
      uuidSchema
    ])
  )
  const optionsFor = definition.isAdministratorOnly
    ? assignRolesOptions
    : dataAssetOptions

  const options = optionsFor({ params, ...checks })

  // The search words are in the address, so a user who has to sign in is
  // returned without them
  return definition.search
    ? {
        ...options,
        plugins: {
          ...options.plugins,
          [signInWithoutQueryPlugin]: { isEnabled: true }
        }
      }
    : options
}

/**
 * The page and the save of one question (UI-PAGES.md sections 5.5 and 5.6), at
 * the manage address and then the question's own address.
 * @param {object} definition - from the definitions
 * @returns {object[]} the GET and POST routes
 */
export function questionRoutes(definition) {
  const path = `${manageAddress}/{identifier}/${definition.path}`
  return [pageRoute(definition, path), saveRoute(definition, path)]
}
