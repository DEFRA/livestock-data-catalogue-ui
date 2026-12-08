import Boom from '@hapi/boom'
import Joi from 'joi'

import { statusCodes } from '#/server/common/constants/status-codes.js'
import {
  CatalogueApiError,
  errorKinds
} from '#/server/common/helpers/catalogue-api/errors.js'
import { formErrorsFrom } from '#/server/common/helpers/catalogue-api/form-errors.js'
import { dataAssetPath } from '#/server/common/helpers/catalogue-api/path-patterns.js'
import { dataAssetChangedDocument } from '#/server/common/helpers/catalogue-api/response-schemas.js'
import { publicationStates } from '#/server/common/helpers/data-assets/publication-state-tag.js'
import { redirectTo } from '#/server/common/helpers/forms/list-pages.js'
import { linksFor } from '../manage-pages.js'
import { manageAddress } from '../manage-paths.js'
import { rememberDraftAgain } from '../manage-message.js'
import { mayHaveSaved, mayNotHaveSavedPage } from '../manage-problem.js'
import { assertCanManage, dataAssetOptions } from '../manage-route.js'
import { kindOf } from './fields/field-kinds.js'
import { leadsTo, returnToPublish } from './question-address.js'
import {
  apiFieldsOf,
  changeDocument,
  checkAnswers,
  formRulesOf,
  savedValuesOf
} from './question-answers.js'
import {
  contextFrom,
  readDataAsset,
  readQuestionContext
} from './question-context.js'
import {
  conflictErrorsOf,
  mustStayCompleteErrors,
  retiredPage
} from './question-failures.js'
import { buildQuestionView } from './question-view.js'

const retiredIsReadOnly = 'RETIRED_IS_READ_ONLY'
const mustStayComplete = 'DEPRECATED_MUST_STAY_COMPLETE'
const returnQuery = Joi.object({
  return: Joi.string().valid(returnToPublish)
})

function showForm(h, view, hasErrors) {
  const response = h.view('manage/form', view)
  return hasErrors ? response.code(statusCodes.badRequest) : response
}

function isAdministrator(request) {
  return request.app.userCapabilities?.canAdministerCatalogue === true
}

/**
 * What every view of the page has in common, so each only says what differs.
 */
function viewMaker(request, question, returnTo) {
  return (context, { values, formErrors = null, revision }) =>
    buildQuestionView({
      question,
      context,
      values,
      formErrors,
      returnTo,
      revision,
      isAdministrator: isAdministrator(request),
      links: linksFor(context.identifier)
    })
}

/**
 * Finds or adds what the answers need (the keywords), then changes the data
 * asset with the revision the user opened the page at (`If-Match`, UD6).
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

  return client.patch(dataAssetPath(context.identifier), {
    body: changeDocument(question, context.identifier, prepared),
    revision: Number(request.payload.revision),
    schema: dataAssetChangedDocument
  })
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
 */
async function conflictPage(failure) {
  const { request, question, context } = failure
  const { document, revision } = await readDataAsset(
    request.catalogueApi,
    context.identifier,
    question.include
  )
  // The permissions may have changed since the page was opened, and the saved
  // answers are only for someone who manages the data asset
  assertCanManage(request, document)
  const fresh = contextFrom({
    identifier: context.identifier,
    document,
    revision,
    choices: context.choices
  })
  const formErrors = conflictErrorsOf({
    question,
    posted: request.payload,
    fresh
  })

  return errorsPage(failure, fresh, formErrors, revision)
}

/**
 * What to show when the API didn't save the answer: a field error, someone
 * else's change (412), a refusal, or the problem page. A code nobody planned
 * for is rethrown, so the user sees the problem page and it is logged as a
 * defect in the UI (UD7).
 */
async function refusedPage(failure) {
  const { error, request, h, question, context, answers } = failure
  if (!(error instanceof CatalogueApiError)) {
    throw error
  }

  if (error.kind === errorKinds.revision) {
    return conflictPage(failure)
  }
  if (error.hasCode(retiredIsReadOnly)) {
    return retiredPage(h, context)
  }

  const formErrors = error.hasCode(mustStayComplete)
    ? mustStayCompleteErrors(question)
    : formErrorsFrom(error, apiFieldsOf(question, context.data, answers))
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

function pageRoute(question, path) {
  return {
    method: 'GET',
    path,
    options: dataAssetOptions({ query: returnQuery }),
    async handler(request, h) {
      const context = await readQuestionContext(request, question)
      if (context.state === publicationStates.retired) {
        // Nothing can change, so there is nothing to ask (UI-PAGES.md section 5)
        throw Boom.notFound()
      }

      const makeView = viewMaker(request, question, request.query.return)
      return showForm(
        h,
        makeView(context, {
          values: savedValuesOf(question, context),
          revision: context.revision
        }),
        false
      )
    }
  }
}

/**
 * Where a save leads, after leaving the "draft again" notice for the page when
 * the API says the change sent a published data asset back to Draft.
 */
function finishSave({ request, h, question, context }, saved) {
  if (saved.body.meta.returnedToDraft) {
    rememberDraftAgain(request, saved.body.data.attributes.titleName)
  }

  const { identifier } = context
  return redirectTo(
    h,
    leadsTo({
      identifier,
      question,
      returnTo: request.payload.return,
      links: linksFor(identifier)
    })
  )
}

async function saveQuestion(question, request, h) {
  const context = await readQuestionContext(request, question)
  if (context.state === publicationStates.retired) {
    return retiredPage(h, context)
  }

  const makeView = viewMaker(request, question, request.payload.return)
  const page = { request, h, question, context, makeView }
  const { answers, formErrors } = checkAnswers(
    question,
    request.payload,
    context.choices
  )
  if (formErrors) {
    return errorsPage(page, context, formErrors)
  }

  let saved
  try {
    saved = await saveAnswers({ request, question, context, answers })
  } catch (error) {
    return refusedPage({ ...page, error, answers })
  }

  return finishSave(page, saved)
}

function saveRoute(question, path) {
  return {
    method: 'POST',
    path,
    options: dataAssetOptions({ form: formRulesOf(question) }),
    handler: (request, h) => saveQuestion(question, request, h)
  }
}

/**
 * The page and the save of one question (UI-PAGES.md section 5.5), at the
 * manage address and then the question's own address.
 * @param {object} question - from the definitions
 * @returns {object[]} the GET and POST routes
 */
export function questionRoutes(question) {
  const path = `${manageAddress}/{identifier}/${question.path}`
  return [pageRoute(question, path), saveRoute(question, path)]
}
