import { statusCodes } from '#/server/common/constants/status-codes.js'
import {
  CatalogueApiError,
  errorKinds
} from '#/server/common/helpers/catalogue-api/errors.js'
import { formErrorsFrom } from '#/server/common/helpers/catalogue-api/form-errors.js'
import { indexIncluded } from '#/server/common/helpers/catalogue-api/json-api.js'
import { logRecordSaved } from '#/server/common/helpers/logging/record-saved-event.js'
import { mayHaveSaved, mayNotHaveSavedPage } from '../manage-problem.js'
import { flowOf } from './question-address.js'
import { apiFieldsOf } from './question-answers.js'
import {
  assertCanUse,
  contextFrom,
  readDataAsset,
  resolveQuestion
} from './question-context.js'
import {
  conflictErrorsOf,
  mustStayCompleteErrors,
  pageErrorsOf,
  refusalPageFor,
  retiredPage
} from './question-failures.js'

/**
 * What a question page shows when the API did not just save the answer
 * (UI-PAGES.md sections 3.1, 3.2 and 5.18): a field error, someone else's change
 * (412), a refusal, or the problem page. Moved out of question-routes.js, which
 * says when to call it.
 */

const retiredIsReadOnly = 'RETIRED_IS_READ_ONLY'
const mustStayComplete = 'DEPRECATED_MUST_STAY_COMPLETE'

/**
 * The form again, with the status 400 when it has errors.
 * @param {import('@hapi/hapi').ResponseToolkit} h
 * @param {object} view - from `buildQuestionView`
 * @param {boolean} hasErrors
 */
export function showForm(h, view, hasErrors) {
  const response = h.view('manage/form', view)
  return hasErrors ? response.code(statusCodes.badRequest) : response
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
export function logSaved(request, question, identifier, record) {
  if (question.savedAction) {
    logRecordSaved(request, {
      action: question.savedAction,
      record: { type: record.type, id: record.id, dataAsset: identifier }
    })
  }
}

/**
 * The page again with errors, status 400, and what the user typed kept. It
 * carries the revision the page was opened at, unless the data asset has a
 * newer one (a change someone else made first).
 */
export function errorsPage(
  { h, request, makeView },
  context,
  formErrors,
  revision
) {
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
 * The page the question says explains this refusal (its `refusals`, by the API's
 * code), or nothing.
 */
function refusalFor({ error, request, h, question, context }) {
  return refusalPageFor(
    h,
    error,
    question,
    context,
    flowOf(request.payload, question),
    request.catalogueApi
  )
}

/**
 * What to show when the API didn't save the answer: a field error, someone
 * else's change (412), a refusal, or the problem page. A code nobody planned
 * for is rethrown, so the user sees the problem page and it is logged as a
 * defect in the UI (UD7).
 * @param {object} failure - what the page was doing (`request`, `h`,
 * `definition`, `question`, `context`, `makeView` and the `answers`) and the
 * `error` the save threw
 */
export async function refusedPage(failure) {
  const { error, request, h, question, context } = failure
  if (!(error instanceof CatalogueApiError)) {
    throw error
  }

  // The first of 2 calls saved something even though the second was refused
  if (error.savedRecord) {
    logSaved(request, question, context.identifier, error.savedRecord)
  }
  if (error.kind === errorKinds.revision) {
    // An action page has no saved answers to name, so a change someone else
    // made first is a page that says so, not the form again (`refusals`)
    return (await refusalFor(failure)) ?? conflictPage(failure)
  }
  if (error.hasCode(retiredIsReadOnly)) {
    return retiredPage(h, context)
  }

  // A refusal the page explains as a page comes before one that is a message
  // on a field, because the same code can be either (removing the only
  // distribution of a deprecated data asset, and changing one)
  const refusal = await refusalFor(failure)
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
