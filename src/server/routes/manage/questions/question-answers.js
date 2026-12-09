import Joi from 'joi'

import { dataAssetPath } from '#/server/common/helpers/catalogue-api/path-patterns.js'
import { dataAssetChangedDocument } from '#/server/common/helpers/catalogue-api/response-schemas.js'
import {
  checkForm,
  revisionField
} from '#/server/common/helpers/forms/form-checks.js'
import { kindOf } from './fields/field-kinds.js'
import { addingYes, returnToPublish } from './question-address.js'

/**
 * Reading and checking the answers of a question page (UI-PAGES.md section
 * 5.5), whatever kinds of question it asks. Each kind (see field-kinds.js)
 * knows its own form fields, its own rule and what it sends to the API.
 */

/**
 * Every field the page's form has: the revision the page was opened at, where
 * to return to (only "publish", from "Check before you publish"), whether the
 * user is adding (only a page of several steps has it), and each question's
 * own.
 * @param {{ fields: object[], steps?: object }} question
 * @returns {Record<string, import('joi').Schema>}
 */
export function formRulesOf(question) {
  return Object.assign(
    {
      revision: revisionField,
      return: Joi.string().valid(returnToPublish),
      // The words the results came from, which the form that saves sends back
      ...(question.search ? { q: Joi.string().allow('') } : {}),
      ...(question.steps ? { adding: Joi.string().valid(addingYes) } : {})
    },
    ...question.fields.map((field) => kindOf(field).formRule(field))
  )
}

/**
 * What the saved answers are read from: the record the page is about, such as
 * a distribution (the page says so in `record`), or else the data asset.
 * @param {{ record?: object }} question
 * @param {{ data: object, included: Map<string, object> }} context
 * @returns {{ data: object, included: Map<string, object> }}
 */
export function answerSourceOf(question, context) {
  return { data: question.record ?? context.data, included: context.included }
}

/**
 * The saved answers, as the form holds them, by the form's field names.
 * @param {{ fields: object[] }} question
 * @param {{ data: object, included: Map<string, object> }} context
 * @returns {Record<string, unknown>}
 */
export function savedValuesOf(question, context) {
  // A page that adds something has no saved answer: what the data asset has
  // under the same name (the owning organisation, for a custodian) isn't it.
  // It can have kept the user's answers for a later page, to show them again
  if (question.hasSavedAnswers === false) {
    return question.keptAnswers ?? {}
  }

  const source = { ...context, ...answerSourceOf(question, context) }
  return Object.assign(
    {},
    ...question.fields.map((field) => kindOf(field).values(field, source))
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
 * What saving a page does (UI-PAGES.md sections 5.5 to 5.7): by default a
 * change to the data asset (`PATCH`). A page that adds, changes or removes
 * something inside it (an assignment, a custodian, a distribution) says where
 * and how in its own `save(identifier)`.
 * @typedef {object} SaveTarget
 * @property {'patch'|'post'|'delete'} method - a `delete` sends no document
 * @property {string} path - the API path
 * @property {string} type - the JSON:API type of the document
 * @property {string} [id] - the ID of the record that is changed
 * @property {Record<string, object>} [relationships] - members the page
 * always sends, such as the governance role
 * @property {boolean} [leavesOutBlanks] - a new record has no `null` to send for
 * an optional answer left blank: it is left out, because there is no old answer
 * to remove (the API takes `null` only to change a record)
 * @property {boolean} [isOutsideDataAsset] - the record is in a list of its own
 * (a data service), so it has no revision to send as `If-Match`
 * @property {(details: { client: object, revision: number, saved: { body: object } }) => Promise<{ body: object }>} [afterSave]
 * - what the page does next, when saving takes 2 calls: with the revision it was
 * opened at and the answer to the first call. Its answer is what the page's
 * save answers with
 * @property {import('joi').Schema} schema - checks the API's answer
 */

/**
 * @param {{ save?: (identifier: string) => SaveTarget }} question
 * @param {string} identifier - a data asset's identifier
 * @returns {SaveTarget}
 */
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

/**
 * The change to send: only the members the page asks. Blank optional answers
 * are `null`, which removes the old answer.
 * @param {{ fields: object[] }} question
 * @param {SaveTarget} target - what the page saves
 * @param {Record<string, unknown>} answers - from `checkAnswers`, with
 * anything a kind prepared
 * @returns {object} a JSON:API document
 */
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

/**
 * The change to a data asset to send.
 * @param {{ fields: object[] }} question
 * @param {string} identifier
 * @param {Record<string, unknown>} answers
 * @returns {object} a JSON:API document
 */
export function changeDocument(question, identifier, answers) {
  return saveDocument(question, saveTargetOf(question, identifier), answers)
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
