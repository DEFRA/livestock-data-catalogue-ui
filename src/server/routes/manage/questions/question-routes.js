import Boom from '@hapi/boom'
import Joi from 'joi'

import { publicationStates } from '#/server/common/helpers/data-assets/publication-state-tag.js'
import { uuidSchema } from '#/server/common/helpers/catalogue-api/path-patterns.js'
import { redirectTo } from '#/server/common/helpers/forms/list-pages.js'
import { signInWithoutQueryPlugin } from '#/server/common/helpers/route-options.js'
import { linksFor } from '../manage-pages.js'
import { manageAddress } from '../manage-paths.js'
import { rememberDraftAgain } from '../manage-message.js'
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
  checkAnswers,
  formRulesOf,
  saveDocument,
  saveTargetOf,
  savedValuesOf
} from './question-answers.js'
import { readQuestionContext } from './question-context.js'
import { retiredPage } from './question-failures.js'
import {
  errorsPage,
  logSaved,
  refusedPage,
  showForm
} from './question-refused.js'
import { buildQuestionView, searchErrorsOf } from './question-view.js'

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
