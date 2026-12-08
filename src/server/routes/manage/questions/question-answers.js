import Joi from 'joi'

import {
  checkForm,
  revisionField
} from '#/server/common/helpers/forms/form-checks.js'
import { kindOf } from './fields/field-kinds.js'
import { returnToPublish } from './question-address.js'

/**
 * Reading and checking the answers of a question page (UI-PAGES.md section
 * 5.5), whatever kinds of question it asks. Each kind (see field-kinds.js)
 * knows its own form fields, its own rule and what it sends to the API.
 */

/**
 * Every field the page's form has: the revision the page was opened at, where
 * to return to (only "publish", from "Check before you publish"), and each
 * question's own.
 * @param {{ fields: object[] }} question
 * @returns {Record<string, import('joi').Schema>}
 */
export function formRulesOf(question) {
  return Object.assign(
    {
      revision: revisionField,
      return: Joi.string().valid(returnToPublish)
    },
    ...question.fields.map((field) => kindOf(field).formRule(field))
  )
}

/**
 * The saved answers, as the form holds them, by the form's field names.
 * @param {{ fields: object[] }} question
 * @param {{ data: object, included: Map<string, object> }} context
 * @returns {Record<string, unknown>}
 */
export function savedValuesOf(question, context) {
  return Object.assign(
    {},
    ...question.fields.map((field) => kindOf(field).values(field, context))
  )
}

/**
 * Checks what the form sent, every question at once, with the page's own
 * words.
 * @param {{ fields: object[] }} question
 * @param {Record<string, unknown>} payload - what the form sent
 * @param {Record<string, object[]>} choices - what each question offered
 * @returns {{ answers: Record<string, unknown>, formErrors: object|null }}
 * `answers` are as the API wants them, when there are no errors
 */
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

/**
 * The change to send: only the members the page asks. Blank optional answers
 * are `null`, which removes the old answer.
 * @param {{ fields: object[] }} question
 * @param {string} identifier
 * @param {Record<string, unknown>} answers - from `checkAnswers`, with
 * anything a kind prepared
 * @returns {object} a JSON:API document
 */
export function changeDocument(question, identifier, answers) {
  const parts = question.fields.map((field) =>
    kindOf(field).document(field, answers[field.id])
  )
  const attributes = Object.assign({}, ...parts.map((part) => part.attributes))
  const relationships = Object.assign(
    {},
    ...parts.map((part) => part.relationships)
  )

  return {
    data: {
      type: 'dataAssets',
      id: identifier,
      ...(Object.keys(attributes).length > 0 ? { attributes } : {}),
      ...(Object.keys(relationships).length > 0 ? { relationships } : {})
    }
  }
}

/**
 * Where the API's errors about each answer are shown, for `formErrorsFrom`:
 * by the member it names.
 * @param {{ fields: object[] }} question
 * @param {object} data - the data asset, for the words of a date out of order
 * @param {Record<string, unknown>} answers - the answers the user gave
 * @returns {Record<string, { id: string, messages: Record<string, string> }>}
 */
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
