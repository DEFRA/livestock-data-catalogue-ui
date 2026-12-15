export function createDocument(page, values) {
  const members = [
    'code',
    'name',
    ...(page.hasDescription ? ['description'] : []),
    ...page.extras.map(({ id }) => id)
  ]

  return {
    data: {
      type: page.key,
      attributes: Object.fromEntries(
        members
          .filter((member) => values[member] !== '')
          .map((member) => [member, values[member]])
      )
    }
  }
}
