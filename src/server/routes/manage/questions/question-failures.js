import { statusCodes } from '#/server/common/constants/status-codes.js'
import { errorTable } from '#/server/common/helpers/catalogue-api/errors.js'
import { conflictErrorsForFields } from '#/server/common/helpers/forms/change-conflict.js'
import { manageDataAssetAddress } from '../manage-paths.js'
import { refusalPage } from '../manage-refusal.js'
import { kindOf } from './fields/field-kinds.js'
import { savedValuesOf } from './question-answers.js'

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
 * Someone else changed the data asset first (412): what each question was
 * changed to, so the user can check their answer. `posted` is what the user
 * typed, which stays in the form.
 * @param {object} options
 * @param {{ fields: object[] }} options.question
 * @param {Record<string, unknown>} options.posted - the form's fields
 * @param {import('./question-context.js').QuestionContext} options.fresh - the
 * data asset as it is now
 */
export function conflictErrorsOf({ question, posted, fresh }) {
  const saved = savedValuesOf(question, fresh)

  return conflictErrorsForFields({
    title: conflictTitle,
    fields: question.fields.map((field) => {
      const kind = kindOf(field)
      const { label, html } = kind.describe(field, {
        values: saved,
        data: fresh.data,
        included: fresh.included,
        choices: fresh.choices[field.id]
      })

      return {
        id: field.id,
        answer: kind.canonical(field, posted),
        saved: kind.canonical(field, saved),
        savedLabel: label,
        savedHtml: html
      }
    })
  })
}
