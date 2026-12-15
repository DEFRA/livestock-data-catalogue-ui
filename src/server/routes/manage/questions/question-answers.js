import Joi from 'joi'

import { dataAssetPath } from '#/server/common/helpers/catalogue-api/path-patterns.js'
import { dataAssetChangedDocument } from '#/server/common/helpers/catalogue-api/response-schemas.js'
import {
  checkForm,
  revisionField
} from '#/server/common/helpers/forms/form-checks.js'
import { kindOf } from './fields/field-kinds.js'
import { addingYes, returnToPublish } from './question-address.js'

export function formRulesOf(question) {
  return Object.assign(
    {
      revision: revisionField,
      return: Joi.string().valid(returnToPublish),
      ...(question.search ? { q: Joi.string().allow('') } : {}),
      ...(question.steps ? { adding: Joi.string().valid(addingYes) } : {})
    },
    ...question.fields.map((field) => kindOf(field).formRule(field))
  )
}

export function answerSourceOf(question, context) {
  return { data: question.record ?? context.data, included: context.included }
}

export function savedValuesOf(question, context) {
  if (question.hasSavedAnswers === false) {
    return question.keptAnswers ?? {}
  }

  const source = { ...context, ...answerSourceOf(question, context) }
  return Object.assign(
    {},
    ...question.fields.map((field) => kindOf(field).values(field, source))
  )
}

export function checkAnswers(question, payload, choices) {
  const answers = Object.fromEntries(
    question.fields.map((field) => [
      field.id,
      kindOf(field).read(field, payload)
    ])
  )
  const rules = Object.fromEntries(
    question.fields.map((field) => [
      field.id,
      kindOf(field).rule(field, choices[field.id])
    ])
  )
  const { values, formErrors } = checkForm(
    rules,
    answers,
    question.fields.map(({ id }) => id)
  )

  return { answers: values, formErrors }
}

export function saveTargetOf(question, identifier) {
  return (
    question.save?.(identifier) ?? {
      method: 'patch',
      path: dataAssetPath(identifier),
      type: 'dataAssets',
      id: identifier,
      schema: dataAssetChangedDocument
    }
  )
}

export function saveDocument(question, target, answers) {
  const parts = question.fields.map((field) =>
    kindOf(field).document(field, answers[field.id])
  )
  const attributes = Object.fromEntries(
    Object.entries(
      Object.assign({}, ...parts.map((part) => part.attributes))
    ).filter(([, value]) => !(target.leavesOutBlanks && value === null))
  )
  const relationships = Object.assign(
    {},
    ...parts.map((part) => part.relationships),
    target.relationships
  )

  return {
    data: {
      type: target.type,
      ...(target.id ? { id: target.id } : {}),
      ...(Object.keys(attributes).length > 0 ? { attributes } : {}),
      ...(Object.keys(relationships).length > 0 ? { relationships } : {})
    }
  }
}

export function changeDocument(question, identifier, answers) {
  return saveDocument(question, saveTargetOf(question, identifier), answers)
}

export function apiFieldsOf(question, data, answers) {
  return Object.fromEntries(
    question.fields.flatMap((field) => {
      const dateOrder = field.dateOrderMessage?.({
        attributes: data.attributes,
        answer: answers[field.id]
      })
      const messages = {
        ...field.messages,
        ...(dateOrder ? { DATE_ORDER: dateOrder } : {})
      }

      return kindOf(field)
        .pointers(field)
        .map((pointer) => [pointer, { id: field.id, messages }])
    })
  )
}
