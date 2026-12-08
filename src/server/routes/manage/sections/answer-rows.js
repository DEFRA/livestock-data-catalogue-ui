/**
 * The rows of a section summary (UI-PAGES.md section 5.4), in the check
 * answers style: each is an answer with a "Change" link to its question when
 * the user can change it. A required answer not given yet shows a link to its
 * question in the value column, such as "Enter the date the data asset was
 * created", with no Change link (the Summary list guidance), and an optional
 * answer left out says "Not provided".
 *
 * A link to a question page that isn't built yet is never shown (see
 * manage-pages.js), so the row says "Not provided" until it is.
 *
 * A row has a `key` and a `kind` that the `appSummaryValue` macro reads (see
 * data-asset-rows.js): `text`, `items` (a list of `{ text, lang? }`) or
 * `link`.
 */

import { nameNotAvailable } from '../../data-assets/data-asset-people.js'

export const notProvided = 'Not provided'

function hasValue(value) {
  if (Array.isArray(value)) {
    return value.length > 0
  }
  return typeof value === 'string' ? value.trim() !== '' : false
}

/**
 * The name of a code or ID in a list. A code the list can't name says so,
 * because an answer that was given is never shown as missing, and a page never
 * shows a code in place of a name.
 * @param {Map<string, string>} names
 * @param {string|null} code
 * @returns {string|undefined} nothing when there is no code
 */
export function nameOfCode(names, code) {
  if (code === null || code === undefined) {
    return undefined
  }
  return names.get(code) ?? nameNotAvailable
}

function valueFields(value) {
  return Array.isArray(value)
    ? { kind: 'items', items: value }
    : { kind: 'text', text: value }
}

/**
 * Makes the function that builds the rows of one section summary.
 * @param {object} options
 * @param {boolean} options.canChange - whether the user may change the data
 * asset: its `meta.permissions` allow it, and it isn't retired
 * @param {(path: string) => string|null} options.linkTo - from `linksFor`:
 * the address of a manage page, or null when it isn't built
 * @returns {(answer: object) => object} `answerRow`, which takes:
 * - `key`: the row's name
 * - `value`: text, or a list of `{ text, lang? }`, or nothing when the answer
 * hasn't been given
 * - `question`: the question's address after the manage address, for the
 * Change link. Leave it out for a row that can't be changed
 * - `members`: the data asset's members the question saves, which decide the
 * warning on a published data asset
 * - `isRequired` and `missingText`: a required answer not given yet is a link
 * with this text
 * - `hiddenText`: what a Change link's hidden text names, such as "title" or
 * "date the data asset was created". Always written out for a row with a
 * question, never made from the key, so it reads well after "Change"
 */
export function createRowBuilder({ canChange, linkTo }) {
  return function answerRow({
    key,
    value,
    question,
    members = [],
    isRequired = false,
    missingText,
    hiddenText
  }) {
    if (question && !hiddenText) {
      throw new TypeError(`The row "${key}" has a question but no hidden text`)
    }

    const href = canChange && question ? linkTo(question) : null
    const row = { key, hiddenText, members }

    if (hasValue(value)) {
      return { ...row, ...valueFields(value), changeHref: href }
    }
    if (isRequired && href) {
      // Nothing to change yet: the link takes the user to answer it
      return { ...row, kind: 'link', href, text: missingText, isAction: true }
    }

    return { ...row, ...valueFields(notProvided), changeHref: href }
  }
}

/**
 * A row that is only shown, such as the identifier, with no question.
 * @param {string} key
 * @param {string|undefined} value
 */
export function shownRow(key, value) {
  return {
    key,
    members: [],
    changeHref: null,
    ...valueFields(hasValue(value) ? value : notProvided)
  }
}
