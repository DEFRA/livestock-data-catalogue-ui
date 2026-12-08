import { buildPagination } from './pagination.js'

const hrefFor = (page) => `/list?page=${page}`

function labels(items) {
  return items.map((item) =>
    item.ellipsis ? '…' : `${item.number}${item.current ? '*' : ''}`
  )
}

describe('#buildPagination', () => {
  test('Should give nothing when everything fits on one page', () => {
    expect(buildPagination({ page: 1, totalPages: 1, hrefFor })).toBeNull()
    expect(buildPagination({ page: 1, totalPages: 0, hrefFor })).toBeNull()
  })

  test('Should show every page of a short list, with next but no previous on the first', () => {
    const pagination = buildPagination({ page: 1, totalPages: 3, hrefFor })

    expect(labels(pagination.items)).toEqual(['1*', '2', '3'])
    expect(pagination.previous).toBeUndefined()
    expect(pagination.next).toEqual({ href: '/list?page=2' })
  })

  test('Should link every page to its own address', () => {
    const { items } = buildPagination({ page: 2, totalPages: 3, hrefFor })

    expect(items.map(({ href }) => href)).toEqual([
      '/list?page=1',
      '/list?page=2',
      '/list?page=3'
    ])
  })

  test('Should show previous but no next on the last page', () => {
    const pagination = buildPagination({ page: 3, totalPages: 3, hrefFor })

    expect(pagination.previous).toEqual({ href: '/list?page=2' })
    expect(pagination.next).toBeUndefined()
  })

  test.each([
    [1, ['1*', '2', '…', '9']],
    [2, ['1', '2*', '3', '…', '9']],
    [5, ['1', '…', '4', '5*', '6', '…', '9']],
    [8, ['1', '…', '7', '8*', '9']],
    [9, ['1', '…', '8', '9*']]
  ])(
    'Should show the first and last pages, the current one and its neighbours on page %d of 9',
    (page, expected) => {
      expect(
        labels(buildPagination({ page, totalPages: 9, hrefFor }).items)
      ).toEqual(expected)
    }
  )

  test('Should not use an ellipsis where only one page is missing', () => {
    expect(
      labels(buildPagination({ page: 4, totalPages: 6, hrefFor }).items)
    ).toEqual(['1', '2', '3', '4*', '5', '6'])
  })

  test('Should say which page is current for screen readers by marking it', () => {
    const { items } = buildPagination({ page: 2, totalPages: 3, hrefFor })

    expect(items.filter(({ current }) => current)).toHaveLength(1)
    expect(items[1]).toMatchObject({ number: 2, current: true })
  })
})
