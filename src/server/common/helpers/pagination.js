function pageNumbersToShow(page, totalPages) {
  const wanted = new Set([1, page - 1, page, page + 1, totalPages])
  return [...wanted]
    .filter((number) => number >= 1 && number <= totalPages)
    .sort((first, second) => first - second)
}

function gapBetween(previous, number) {
  const missing = number - previous - 1
  if (missing < 1) {
    return []
  }
  return missing === 1 ? [previous + 1] : [null]
}

function withGaps(numbers) {
  const shown = []
  let previous = 0
  for (const number of numbers) {
    shown.push(...gapBetween(previous, number), number)
    previous = number
  }
  return shown
}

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
