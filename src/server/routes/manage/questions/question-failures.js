import { statusCodes } from '#/server/common/constants/status-codes.js'
import { errorTable } from '#/server/common/helpers/catalogue-api/errors.js'
import { conflictErrorsForFields } from '#/server/common/helpers/forms/change-conflict.js'
import { manageDataAssetAddress } from '../manage-paths.js'
import { refusalPage } from '../manage-refusal.js'
import { kindOf } from './fields/field-kinds.js'
import { answerSourceOf, savedValuesOf } from './question-answers.js'

/**
 * What a question page says when the API doesn't just save the answer
 * (UI-PAGES.md sections 3.1, 3.2 and 5.18): a data asset that was retired
 * meanwhile, a deprecated one that would stop being complete, and a change
 * someone else made first. The wording is for the designer (UQ8).
 */

const conflictTitle =
  'Someone else changed this data asset after you opened this page'

/**
 * "You cannot change [title]": the data asset was retired after the user
 * opened the page. A retired data asset's question pages are "Page not
 * found" when opened.
 */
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

/**
 * The answer would make a deprecated data asset fail a publication check, and
 * catalogue users can still see it (`DEPRECATED_MUST_STAY_COMPLETE`). The API
 * names the member the check is about, not a member of the request, so the
 * message is on the page's first question.
 * @param {{ fields: { id: string }[] }} question
 */
export function mustStayCompleteErrors(question) {
  const text = errorTable.DEPRECATED_MUST_STAY_COMPLETE.message
  const [first] = question.fields

  return {
    errorSummary: [{ text, href: `#${first.id}` }],
    fieldErrors: { [first.id]: { text } }
  }
}

/**
 * The page that explains a refusal, for a code the page says is one: nothing on
 * its form is wrong, so it is a page, not an error message (UI-PAGES.md section
 * 5.18). A page lists its own in `refusals`, by the API's code, each a function
 * of the page's context that gives the words and the links. It may be
 * asynchronous, for a refusal that has to read something to say it (the titles
 * of the data assets that link to a draft).
 * @param {import('@hapi/hapi').ResponseToolkit} h
 * @param {import('#/server/common/helpers/catalogue-api/errors.js').CatalogueApiError} error
 * @param {{ refusals?: Record<string, (context: object, details: { error: object, flow: import('./question-address.js').Flow, client: object }) => object|Promise<object>> }} question
 * @param {object} context - the page's context: the data asset's identifier and
 * title
 * @param {import('./question-address.js').Flow} flow - how the user came to the
 * page, for a link that goes on from it
 * @param {object} client - the catalogue API client, for a refusal that reads
 * @returns {Promise<object|null>} null when the page has no refusal for any of
 * the error's codes
 */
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

/**
 * The words of an error that the API gives with no member at fault, such as a
 * list that is full or an assignment that overlaps another. A page with such
 * errors says each in its own `pageMessages`, by the API's code: the words
 * (text, or a function of what the user answered, for words that name the
 * person chosen) and the field to show them on, the first by default.
 * @typedef {object} PageMessage
 * @property {string|((details: { answers: Record<string, unknown>, choices: Record<string, object[]> }) => string)} text
 * @property {string} [field] - the field's ID, when not the first
 */

/**
 * What the user sees when the API refuses an answer with a code that names no
 * member (UI-PAGES.md section 3.2): the page's words, as a message on one
 * field.
 * @param {import('#/server/common/helpers/catalogue-api/errors.js').CatalogueApiError} error
 * @param {{ fields: { id: string }[], pageMessages?: Record<string, PageMessage> }} question
 * @param {object} details - what the user answered, and what the page offered
 * @returns {import('#/server/common/helpers/forms/form-checks.js').FormErrors|null}
 * null when the page has no words for any of the error's codes
 */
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

/**
 * Someone else changed the data asset first (412): what each question was
 * changed to, so the user can check their answer. `posted` is what the user
 * typed, which stays in the form. A page that adds something has no saved
 * answer to name, so it only says the data asset changed.
 * @param {object} options
 * @param {{ fields: object[], hasSavedAnswers?: boolean }} options.question
 * @param {Record<string, unknown>} options.posted - the form's fields
 * @param {import('./question-context.js').QuestionContext} options.fresh - the
 * data asset as it is now
 */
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
