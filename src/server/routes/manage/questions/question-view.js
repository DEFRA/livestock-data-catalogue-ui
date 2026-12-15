import { formPageOf } from '#/server/common/helpers/forms/field-view.js'
import { errorTargetOf, kindOf } from './fields/field-kinds.js'
import { backTo, questionAddress } from './question-address.js'
import { noticeFor } from './question-notice.js'

const registerPersonAddress = '/admin/people/find'
const searchFieldId = 'q'

export function searchErrorsOf({ search }) {
  const text = search?.view.error
  return text
    ? {
        errorSummary: [{ text, href: `#${searchFieldId}` }],
        fieldErrors: {}
      }
    : null
}

function searchWordsOf(search) {
  return search?.view.words ?? ''
}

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

function noteOf(note, isAdministrator) {
  return {
    paragraphs: note?.paragraphs ?? [],
    link:
      note?.hasRegisterPersonLink && isAdministrator
        ? { text: 'Register a person', href: registerPersonAddress }
        : null
  }
}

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
    formAction: questionAddress(identifier, question),
    searchWords: searchWordsOf(search),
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
    ...(question.hasNoSavingNotice
      ? { warning: null, inset: null }
      : noticeFor(state, question.fields)),
    beforeFields: noteOf(question.beforeFields, isAdministrator),
    afterFields: noteOf(question.afterFields, isAdministrator),
    ...formPageOf(views, linkedTo(question, values, formErrors))
  }
}
