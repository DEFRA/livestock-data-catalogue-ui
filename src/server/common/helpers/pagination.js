/**
 * The items for GOV.UK Frontend's pagination component, for a list that has
 * more than one page: the first and last pages, the current one and its
 * neighbours, with an ellipsis where pages are left out. An ellipsis never
 * stands for a single page, which is shown instead.
 */

function pageNumbersToShow(page, totalPages) {
  const wanted = new Set([1, page - 1, page, page + 1, totalPages])
  return [...wanted]
    .filter((number) => number >= 1 && number <= totalPages)
    .sort((first, second) => first - second)
}

function withGaps(numbers) {
  const shown = []
  let previous = 0
  for (const number of numbers) {
    const missing = number - previous - 1
    if (missing === 1) {
      shown.push(previous + 1)
    } else if (missing > 1) {
      shown.push(null)
    }
    shown.push(number)
    previous = number
  }
  return shown
}

/**
 * @param {object} options
 * @param {number} options.page - the current page, from 1
 * @param {number} options.totalPages
 * @param {(page: number) => string} options.hrefFor - the address of a page
 * @returns {object|null} the component's params, or null when there is only
 * one page
 */
export function buildPagination({ page, totalPages, hrefFor }) {
  if (totalPages <= 1) {
    return null
  }

  const items = withGaps(pageNumbersToShow(page, totalPages)).map((number) =>
    number === null
      ? { ellipsis: true }
      : { number, href: hrefFor(number), current: number === page }
  )

  return {
    items,
    ...(page > 1 ? { previous: { href: hrefFor(page - 1) } } : {}),
    ...(page < totalPages ? { next: { href: hrefFor(page + 1) } } : {})
  }
}
