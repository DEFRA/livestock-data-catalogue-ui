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
const searchFieldId = 'q'

/**
 * The errors of a search the user made wrongly (no words, or too many), for
 * the error summary, which links to the search box. A page with no search, or a
 * search with nothing wrong, has none.
 * @param {{ search?: { view: { error: string|null } } }} context
 * @returns {import('#/server/common/helpers/forms/form-checks.js').FormErrors|null}
 */
export function searchErrorsOf({ search }) {
  const text = search?.view.error
  return text
    ? {
        errorSummary: [{ text, href: `#${searchFieldId}` }],
        fieldErrors: {}
      }
    : null
}

/**
 * Where the page's form posts to: the page's own address, with the search
 * words the results came from, so the answer is checked against the same
 * results. The words are in the address, which is never logged.
 */
function formActionOf(identifier, question, search) {
  const address = questionAddress(identifier, question)
  return search?.view.words
    ? `${address}?${new URLSearchParams({ [searchFieldId]: search.view.words })}`
    : address
}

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
 * What an action page says first, after its heading: a warning, some
 * paragraphs and a link to a page that is built (`path`, after the manage
 * address). A link to a page that isn't built is left out.
 * @param {{ warning?: string, paragraphs?: string[], link?: { text: string, path: string } }} [intro]
 * @param {(path: string) => string|null} links - from `linksFor`
 */
function introOf(intro, links) {
  if (!intro) {
    return null
  }

  const href = intro.link ? links(intro.link.path) : null
  return {
    warning: intro.warning ?? null,
    paragraphs: intro.paragraphs ?? [],
    link: href ? { text: intro.link.text, href } : null
  }
}

/**
 * The button a page with a search offers when there is nothing to choose from
 * (nothing searched yet, or no matches): a form of its own that sends one
 * answer, such as "Deprecate without a replacement", because a single radio
 * can't be a choice. Nothing for a page with no such answer, or while the
 * search has results.
 * @param {{ searchAlternative?: { fieldId: string, value: string, buttonText: string } }} question
 * @param {{ view: { hidesForm: boolean } }} [search]
 * @param {string} identifier
 */
function alternativeOf(question, search, identifier) {
  const alternative = question.searchAlternative
  if (!alternative || !search?.view.hidesForm) {
    return null
  }

  return {
    ...alternative,
    action: questionAddress(identifier, question)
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
  const { identifier, title, state, choices, search } = context
  // A page that names its own heading (deprecate, retire) labels its one
  // question as it would any of several
  const isSingle = question.fields.length === 1 && !question.hasOwnHeading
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
    formAction: formActionOf(identifier, question, search),
    // The search that finds what the page's radios offer, and its address
    search: search
      ? { ...search.view, action: questionAddress(identifier, question) }
      : undefined,
    submitText: question.submitText ?? 'Save and continue',
    submitClasses: question.submitClasses,
    alternative: alternativeOf(question, search, identifier),
    intro: introOf(question.intro, links),
    revision,
    returnTo: flow.returnTo,
    isAdding: flow.isAdding,
    // A page for an action (deprecate, retire, delete) has its own warning, so
    // it has no word on what saving does to the catalogue
    ...(question.hasNoSavingNotice
      ? { warning: null, inset: null }
      : noticeFor(state, question.fields)),
    beforeFields: noteOf(question.beforeFields, isAdministrator),
    afterFields: noteOf(question.afterFields, isAdministrator),
    ...formPageOf(views, linkedTo(question, values, formErrors))
  }
}
