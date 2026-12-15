import { manageDataAssetAddress } from '../manage-paths.js'

export const returnToPublish = 'publish'

export const addingYes = 'yes'

export function questionAddress(identifier, question) {
  return manageDataAssetAddress(identifier, ...question.path.split('/'))
}

export function flowOf(source, question) {
  return {
    returnTo: source.return,
    isAdding: question.steps !== undefined && source.adding === addingYes
  }
}

export function withFlow(href, { isAdding, returnTo }) {
  const query = new URLSearchParams([
    ...(isAdding ? [['adding', addingYes]] : []),
    ...(returnTo ? [['return', returnTo]] : [])
  ]).toString()

  return query === '' ? href : `${href}?${query}`
}

export function stepAddress(step, { links, flow }) {
  const href = links(step.path, step.params)
  if (href === null) {
    return null
  }

  return withFlow(href, {
    isAdding: step.isAdding ?? flow.isAdding,
    returnTo: flow.returnTo
  })
}

export function leadsTo({ identifier, question, returnTo, links }) {
  const publish = returnTo === returnToPublish ? links('publish') : null
  if (publish) {
    return publish
  }

  return question.section
    ? manageDataAssetAddress(identifier, question.section)
    : manageDataAssetAddress(identifier)
}

export function backTo({ identifier, question, flow, params, links }) {
  const step = question.steps?.previous?.({ isAdding: flow.isAdding, params })
  const href = step ? stepAddress(step, { links, flow }) : null

  return (
    href ?? leadsTo({ identifier, question, returnTo: flow.returnTo, links })
  )
}

export function nextTo({
  identifier,
  question,
  flow,
  params,
  answers,
  saved,
  links
}) {
  const own = question.goesTo?.({ identifier, answers, links })
  if (own) {
    return own
  }

  const step = question.steps?.next?.({
    isAdding: flow.isAdding,
    params,
    answers,
    saved
  })
  const href = step ? stepAddress(step, { links, flow }) : null

  return (
    href ?? leadsTo({ identifier, question, returnTo: flow.returnTo, links })
  )
}
