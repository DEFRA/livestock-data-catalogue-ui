import { statusCodes } from '#/server/common/constants/status-codes.js'

/**
 * The pages that explain a refusal (UI-PAGES.md section 5.18): when the API
 * refuses an action because of a state, a permission or a rule the user can't
 * fix on a form, the user sees a page, not an error message (UD7). It has an
 * `h1`, a short explanation and links to go on, and no error summary, because
 * nothing on a form is wrong.
 */

/**
 * @param {import('@hapi/hapi').ResponseToolkit} h
 * @param {object} refusal
 * @param {string} refusal.heading - the page's `h1`, and its title
 * @param {string[]} refusal.paragraphs - the explanation
 * @param {{ text: string, href: string }[]} refusal.links - where to go on
 * @param {number} [statusCode] - as the API answered: 403, 409 or 422
 */
export function refusalPage(
  h,
  { heading, paragraphs, links },
  statusCode = statusCodes.conflict
) {
  return h
    .view('manage/refusal', { pageTitle: heading, heading, paragraphs, links })
    .code(statusCode)
}
