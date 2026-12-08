import { formPageOf } from '#/server/common/helpers/forms/field-view.js'
import { errorTargetOf, kindOf } from './fields/field-kinds.js'
import { backTo, questionAddress } from './question-address.js'
import { noticeFor } from './question-notice.js'

/**
 * What a question page shows (UI-PAGES.md sections 1 and 5.5), drawn by
 * `manage/form.njk`: a back link, the data asset's title as the caption, what
 * saving will do (a published or deprecated data asset), the question, and a
 * "Save and continue" button. A page that asks one question has the question
 * as its heading, so it is the label or the legend (`isPageHeading`); a page
 * with several has its own heading, and each question is labelled.
 */

const registerPersonAddress = '/admin/people/find'

/**
 * The error summary's links go to the box the problem is in, which is the
 * first box for a date (the Date input guidance).
 */
function linkedTo(question, values, formErrors) {
  if (!formErrors) {
    return null
  }

  const targets = new Map(
    question.fields.map((field) => [
      `#${field.id}`,
      errorTargetOf(field, values)
    ])
  )
  return {
    ...formErrors,
    errorSummary: formErrors.errorSummary.map((item) => ({
      ...item,
      href: targets.get(item.href) ?? item.href
    }))
  }
}

/**
 * What goes before or after the questions: the page's own words, and for an
 * administrator a link to register a person.
 */
function noteOf(note, isAdministrator) {
  return {
    paragraphs: note?.paragraphs ?? [],
    link:
      note?.hasRegisterPersonLink && isAdministrator
        ? { text: 'Register a person', href: registerPersonAddress }
        : null
  }
}

/**
 * @param {object} options
 * @param {object} options.question - from the definitions
 * @param {import('./question-context.js').QuestionContext} options.context
 * @param {Record<string, unknown>} options.values - the answers to show: the
 * saved ones, or what the user typed
 * @param {object|null} options.formErrors
 * @param {import('./question-address.js').Flow} options.flow - how the user
 * came to the page: from "Check before you publish", and whether they are
 * going through the steps of adding something
 * @param {Record<string, string>} options.params - the address's parameters,
 * such as the ID of the distribution the page is about
 * @param {number} options.revision - the revision the form carries
 * @param {boolean} options.isAdministrator
 * @param {(path: string, params?: Record<string, string>) => string|null} options.links - from `linksFor`
 */
export function buildQuestionView({
  question,
  context,
  values,
  formErrors,
  flow,
  params,
  revision,
  isAdministrator,
  links
}) {
  const { identifier, title, state, choices } = context
  const isSingle = question.fields.length === 1
  const fieldErrors = formErrors?.fieldErrors ?? {}
  const views = question.fields.map((field) =>
    kindOf(field).view(field, {
      values,
      fieldErrors,
      isPageHeading: isSingle,
      choices: choices[field.id]
    })
  )

  return {
    pageTitle: question.heading,
    caption: question.caption ?? title,
    ...(isSingle ? {} : { heading: question.heading }),
    backHref: backTo({ identifier, question, flow, params, links }),
    formAction: questionAddress(identifier, question),
    submitText: question.submitText ?? 'Save and continue',
    revision,
    returnTo: flow.returnTo,
    isAdding: flow.isAdding,
    ...noticeFor(state, question.fields),
    beforeFields: noteOf(question.beforeFields, isAdministrator),
    afterFields: noteOf(question.afterFields, isAdministrator),
    ...formPageOf(views, linkedTo(question, values, formErrors))
  }
}
