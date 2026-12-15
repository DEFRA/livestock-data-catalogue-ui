import Joi from 'joi'

import { statusCodes } from '#/server/common/constants/status-codes.js'
import { buildPagination } from '#/server/common/helpers/pagination.js'

const pagePattern = /^[1-9]\d{0,5}$/
const firstPage = 1

const text = Joi.string().allow('')

export const listQuerySchema = Joi.object({
  page: Joi.alternatives().try(text, Joi.array().items(text))
}).unknown(true)

export function readPageNumber(value) {
  if (value === undefined) {
    return firstPage
  }

  return typeof value === 'string' && pagePattern.test(value)
    ? Number(value)
    : null
}

export function isPastLastPage(page, totalPages) {
  return page > Math.max(totalPages, firstPage)
}

export function listPageTitle(title, page, totalPages) {
  return totalPages > firstPage
    ? `${title} (page ${page} of ${totalPages})`
    : title
}

export function listPagination(address, page, totalPages) {
  return buildPagination({
    page,
    totalPages,
    hrefFor: (number) =>
      number === firstPage ? address : `${address}?page=${number}`
  })
}

export function redirectTo(h, address) {
  return h.redirect(address).code(statusCodes.seeOther)
}
