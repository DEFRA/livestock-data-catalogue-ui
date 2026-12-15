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

const retiredIsReadOnly = 'RETIRED_IS_READ_ONLY'
const mustStayComplete = 'DEPRECATED_MUST_STAY_COMPLETE'

export function showForm(h, view, hasErrors) {
  const response = h.view('manage/form', view)
  return hasErrors ? response.code(statusCodes.badRequest) : response
}

export function logSaved(request, question, identifier, record) {
  if (question.savedAction) {
    logRecordSaved(request, {
      action: question.savedAction,
      record: { type: record.type, id: record.id, dataAsset: identifier }
    })
  }
}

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

async function conflictPage(failure) {
  const { request, definition, context } = failure
  const { document, revision } = await readDataAsset(
    request.catalogueApi,
    context.identifier,
    definition.include
  )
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

function fieldErrorsFor({ error, question, context, answers }) {
  if (error.hasCode(mustStayComplete)) {
    return mustStayCompleteErrors(question)
  }

  return (
    pageErrorsOf(error, question, { answers, choices: context.choices }) ??
    formErrorsFrom(error, apiFieldsOf(question, context.data, answers))
  )
}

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

export async function refusedPage(failure) {
  const { error, request, h, question, context } = failure
  if (!(error instanceof CatalogueApiError)) {
    throw error
  }

  if (error.savedRecord) {
    logSaved(request, question, context.identifier, error.savedRecord)
  }
  if (error.kind === errorKinds.revision) {
    return (await refusalFor(failure)) ?? conflictPage(failure)
  }
  if (error.hasCode(retiredIsReadOnly)) {
    return retiredPage(h, context)
  }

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
