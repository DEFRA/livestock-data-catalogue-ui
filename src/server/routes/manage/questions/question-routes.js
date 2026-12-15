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
const addressParameterPattern = /\{(\w{1,32})\}/g

function queryOf(definition) {
  return definition.search
    ? returnQuery.keys(definition.search.query)
    : returnQuery
}

function startAgain(h, identifier, question) {
  return redirectTo(
    h,
    questionAddress(identifier, { path: question.startAgainAt })
  )
}

function skipAddress(request, question, context) {
  const step = question.skipTo?.(context)
  return step
    ? stepAddress(step, {
        links: linksFor(context.identifier),
        flow: flowOf(request.query, question)
      })
    : null
}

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

function finishSave({ request, h, question, context, answers }, saved) {
  const { body } = saved
  logSaved(
    request,
    question,
    context.identifier,
    saved.savedRecord ??
      body?.data ??
      saveTargetOf(question, context.identifier)
  )
  question.forget?.(request)
  question.afterSaved?.({ request, context, answers })
  if (body?.meta?.returnedToDraft) {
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
  question.keep?.(request, answers)
  if (question.isSaveNeeded?.(answers) === false) {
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

export function questionRoutes(definition) {
  const path = `${manageAddress}/{identifier}/${definition.path}`
  return [pageRoute(definition, path), saveRoute(definition, path)]
}
