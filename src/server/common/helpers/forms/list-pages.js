import Joi from 'joi'

import { statusCodes } from '#/server/common/constants/status-codes.js'
import { buildPagination } from '#/server/common/helpers/pagination.js'

/**
 * What the lists of records share (UI-PAGES.md sections 5 and 6): 10 to a page,
 * with GOV.UK pagination, and "(page 1 of 3)" in the page title, on the first
 * page too.
 */

// A page number: a whole number from 1, of at most 6 digits and no leading 0
const pagePattern = /^[1-9]\d{0,5}$/
const firstPage = 1

const text = Joi.string().allow('')

/**
 * For a list route's `query`: only the shape (text, or text repeated); the
 * page number is checked by `readPageNumber`. Other parameters are let
 * through, and ignored.
 */
export const listQuerySchema = Joi.object({
  page: Joi.alternatives().try(text, Joi.array().items(text))
}).unknown(true)

/**
 * @param {unknown} value - the `page` parameter
 * @returns {number|null} the page number: 1 when there is none, and null when
 * it isn't a whole number from 1, so the page goes back to page 1
 */
export function readPageNumber(value) {
  if (value === undefined) {
    return firstPage
  }

  return typeof value === 'string' && pagePattern.test(value)
    ? Number(value)
    : null
}

/**
 * Whether a list has no page with this number. With no items at all, page 1
 * is the only page.
 * @param {number} page
 * @param {number} totalPages
 * @returns {boolean}
 */
export function isPastLastPage(page, totalPages) {
  return page > Math.max(totalPages, firstPage)
}

/**
 * The page title of a list: "People (page 1 of 3)". A list of one page has no
 * page count.
 * @param {string} title
 * @param {number} page
 * @param {number} totalPages
 * @returns {string}
 */
export function listPageTitle(title, page, totalPages) {
  return totalPages > firstPage
    ? `${title} (page ${page} of ${totalPages})`
    : title
}

/**
 * The pagination component's parameters for a list, or null for one page.
 * @param {string} address - the list's address, such as /admin/organisations
 * @param {number} page
 * @param {number} totalPages
 */
export function listPagination(address, page, totalPages) {
  return buildPagination({
    page,
    totalPages,
    hrefFor: (number) =>
      number === firstPage ? address : `${address}?page=${number}`
  })
}

/**
 * Sends the user to a page, with a 303 (post, redirect, get).
 * @param {import('@hapi/hapi').ResponseToolkit} h
 * @param {string} address
 */
export function redirectTo(h, address) {
  return h.redirect(address).code(statusCodes.seeOther)
}
