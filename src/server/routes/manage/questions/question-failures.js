import { statusCodes } from '#/server/common/constants/status-codes.js'
import { errorTable } from '#/server/common/helpers/catalogue-api/errors.js'
import { conflictErrorsForFields } from '#/server/common/helpers/forms/change-conflict.js'
import { manageDataAssetAddress } from '../manage-paths.js'
import { refusalPage } from '../manage-refusal.js'
import { kindOf } from './fields/field-kinds.js'
import { answerSourceOf, savedValuesOf } from './question-answers.js'

const conflictTitle =
  'Someone else changed this data asset after you opened this page'

export function retiredPage(h, { identifier, title }) {
  return refusalPage(
    h,
    {
      heading: `You cannot change ${title}`,
      paragraphs: ['It has been retired, so it cannot be changed.'],
      links: [
        {
          text: `Return to ${title}`,
          href: manageDataAssetAddress(identifier)
        }
      ]
    },
    statusCodes.conflict
  )
}

export function mustStayCompleteErrors(question) {
  const text = errorTable.DEPRECATED_MUST_STAY_COMPLETE.message
  const [first] = question.fields

  return {
    errorSummary: [{ text, href: `#${first.id}` }],
    fieldErrors: { [first.id]: { text } }
  }
}

export async function refusalPageFor(
  h,
  error,
  question,
  context,
  flow,
  client
) {
  const refusals = question.refusals ?? {}
  const code = Object.keys(refusals).find((candidate) =>
    error.hasCode(candidate)
  )

  return code === undefined
    ? null
    : refusalPage(
        h,
        await refusals[code](context, { error, flow, client }),
        statusCodes.conflict
      )
}

export function pageErrorsOf(error, question, details) {
  const messages = question.pageMessages ?? {}
  const code = Object.keys(messages).find((candidate) =>
    error.hasCode(candidate)
  )
  if (code === undefined) {
    return null
  }

  const { text, field } = messages[code]
  const fieldId = field ?? question.fields[0].id
  const message = typeof text === 'function' ? text(details) : text

  return {
    errorSummary: [{ text: message, href: `#${fieldId}` }],
    fieldErrors: { [fieldId]: { text: message } }
  }
}

export function conflictErrorsOf({ question, posted, fresh }) {
  const saved = savedValuesOf(question, fresh)
  const hasSavedAnswers = question.hasSavedAnswers !== false
  const source = answerSourceOf(question, fresh)

  return conflictErrorsForFields({
    title: conflictTitle,
    fields: question.fields.map((field) => {
      const kind = kindOf(field)
      const answer = kind.canonical(field, posted)
      const { label, html } = hasSavedAnswers
        ? kind.describe(field, {
            values: saved,
            data: source.data,
            included: source.included,
            choices: fresh.choices[field.id]
          })
        : {}

      return {
        id: field.id,
        answer,
        saved: hasSavedAnswers ? kind.canonical(field, saved) : answer,
        savedLabel: label,
        savedHtml: html
      }
    })
  })
}
