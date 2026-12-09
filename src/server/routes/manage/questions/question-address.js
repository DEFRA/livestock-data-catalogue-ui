import { manageDataAssetAddress } from '../manage-paths.js'

/**
 * Where a question page is, and where it leads (UI-PAGES.md sections 1, 5.5 and
 * 5.7): after saving, the section summary, or "Check before you publish" when
 * the user came from there. A page that is one of several steps of adding
 * something (a distribution) says in `steps` where the step before it and the
 * step after it are, and the user is led through them while adding.
 */

/**
 * The only place a question page returns to besides its section summary: the
 * `?return=publish` that "Check before you publish" adds to its links. Nothing
 * else is accepted, so the address can't send a user anywhere.
 */
export const returnToPublish = 'publish'

/**
 * Whether the user is going through the steps of adding something: the
 * `?adding=yes` that the steps add to each other's links. Nothing else is
 * accepted, and a page with no steps ignores it.
 */
export const addingYes = 'yes'

/**
 * Where a step is, and how the user came to it.
 * @typedef {object} Flow
 * @property {string|undefined} returnTo - `publish`, or nothing
 * @property {boolean} isAdding
 */

/**
 * A step of a page that takes several, as `steps` gives it.
 * @typedef {object} Step
 * @property {string} path - a manage page's path after the manage address,
 * which can have an ID in braces, such as `distributions/{distributionId}/type`
 * @property {Record<string, string>} [params] - the IDs that the braces stand
 * for, each a UUID
 * @property {boolean} [isAdding] - whether the user is going through the steps
 * of adding at that page, when that is not the same as at this one: the first
 * step after the page that adds starts it
 */

/**
 * @param {string} identifier
 * @param {{ path: string }} question
 * @returns {string} for example /manage/data-assets/DA11111/about/title
 */
export function questionAddress(identifier, question) {
  return manageDataAssetAddress(identifier, ...question.path.split('/'))
}

/**
 * How the user came to a page, from its address or its form's hidden fields.
 * @param {{ return?: string, adding?: string }} source - `request.query` or
 * `request.payload`, already checked by the route
 * @param {{ steps?: object }} question
 * @returns {Flow}
 */
export function flowOf(source, question) {
  return {
    returnTo: source.return,
    isAdding: question.steps !== undefined && source.adding === addingYes
  }
}

/**
 * An address with what keeps the user in the flow: that they are adding, and
 * where they came from.
 * @param {string} href
 * @param {Flow} flow
 * @returns {string}
 */
export function withFlow(href, { isAdding, returnTo }) {
  const query = new URLSearchParams([
    ...(isAdding ? [['adding', addingYes]] : []),
    ...(returnTo ? [['return', returnTo]] : [])
  ]).toString()

  return query === '' ? href : `${href}?${query}`
}

/**
 * The address of a step, with what keeps the user in the flow. Nothing when the
 * step's page isn't built.
 * @param {Step} step
 * @param {object} options
 * @param {(path: string, params?: Record<string, string>) => string|null} options.links
 * @param {Flow} options.flow
 */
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

/**
 * Where a save leads when the page has nowhere further to go: the section
 * summary, or "Check before you publish" when the user came from there.
 * @param {object} options
 * @param {string} options.identifier
 * @param {{ section?: string }} options.question - a page with no section
 * goes to the overview
 * @param {string|undefined} options.returnTo - `publish`, or nothing
 * @param {(path: string) => string|null} options.links - from `linksFor`
 * @returns {string} "Check before you publish" when the user came from there
 * and it exists, otherwise the section summary
 */
export function leadsTo({ identifier, question, returnTo, links }) {
  const publish = returnTo === returnToPublish ? links('publish') : null
  if (publish) {
    return publish
  }

  // A page that is not about a section (deprecating, retiring, deleting) goes
  // back to the overview
  return question.section
    ? manageDataAssetAddress(identifier, question.section)
    : manageDataAssetAddress(identifier)
}

/**
 * The page the back link goes to: the step before this one, if the page has
 * one here, and otherwise where a save leads.
 * @param {object} options
 * @param {string} options.identifier
 * @param {{ section?: string, steps?: object }} options.question
 * @param {Flow} options.flow
 * @param {Record<string, string>} options.params - the address's parameters
 * @param {(path: string, params?: Record<string, string>) => string|null} options.links
 */
export function backTo({ identifier, question, flow, params, links }) {
  const step = question.steps?.previous?.({ isAdding: flow.isAdding, params })
  const href = step ? stepAddress(step, { links, flow }) : null

  return (
    href ?? leadsTo({ identifier, question, returnTo: flow.returnTo, links })
  )
}

/**
 * The page a save leads to: the step after this one, if the page has one here,
 * and otherwise the section summary, or "Check before you publish".
 * @param {object} options
 * @param {string} options.identifier
 * @param {{ section?: string, steps?: object, goesTo?: Function }} options.question
 * - a page with `goesTo` says its own address, which comes first (an outcome
 * page, or the overview when the user answered "No")
 * @param {Flow} options.flow
 * @param {Record<string, string>} options.params - the address's parameters
 * @param {Record<string, unknown>} options.answers - what the user answered
 * @param {object} [options.saved] - the API's answer to the save, when there
 * was one: a new distribution's ID is in it
 * @param {(path: string, params?: Record<string, string>) => string|null} options.links
 */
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
