import { statusCodes } from '#/server/common/constants/status-codes.js'
import {
  isPastLastPage,
  listPageTitle,
  listPagination,
  listQuerySchema,
  readPageNumber,
  redirectTo
} from './admin-pages.js'

describe('#readPageNumber', () => {
  test.each([
    [undefined, 1],
    ['1', 1],
    ['2', 2],
    ['999999', 999999]
  ])('Should read %j as page %i', (value, page) => {
    expect(readPageNumber(value)).toBe(page)
  })

  test.each([
    '0',
    '01',
    '-1',
    '1.5',
    'abc',
    '',
    ' 1',
    '1 ',
    '1000000',
    ['1', '2'],
    2,
    null
  ])('Should read %j as no page, so the list goes back to page 1', (value) => {
    expect(readPageNumber(value)).toBeNull()
  })
})

describe('#isPastLastPage', () => {
  test.each([
    [1, 0, false],
    [2, 0, true],
    [1, 1, false],
    [2, 1, true],
    [3, 3, false],
    [4, 3, true]
  ])(
    'Should say page %i of %i pages is past the last: %s',
    (page, total, isPast) => {
      expect(isPastLastPage(page, total)).toBe(isPast)
    }
  )
})

describe('#listPageTitle', () => {
  test('Should add the page count, on the first page too', () => {
    expect(listPageTitle('People', 1, 3)).toBe('People (page 1 of 3)')
    expect(listPageTitle('People', 3, 3)).toBe('People (page 3 of 3)')
  })

  test.each([0, 1])('Should leave it out for %i pages', (totalPages) => {
    expect(listPageTitle('People', 1, totalPages)).toBe('People')
  })
})

describe('#listPagination', () => {
  test('Should have none for one page', () => {
    expect(listPagination('/admin/people', 1, 1)).toBeNull()
  })

  test('Should link the first page to the list itself, and the others by number', () => {
    const pagination = listPagination('/admin/people', 2, 3)

    expect(pagination.items.map(({ href }) => href)).toEqual([
      '/admin/people',
      '/admin/people?page=2',
      '/admin/people?page=3'
    ])
    expect(pagination.previous.href).toBe('/admin/people')
    expect(pagination.next.href).toBe('/admin/people?page=3')
  })
})

describe('#listQuerySchema', () => {
  test.each([
    [{}],
    [{ page: '2' }],
    [{ page: ['1', '2'] }],
    [{ other: 'ignored' }]
  ])('Should accept %j', (query) => {
    expect(listQuerySchema.validate(query).error).toBeUndefined()
  })

  test('Should refuse a page that is an object', () => {
    expect(listQuerySchema.validate({ page: { a: 1 } }).error).toBeDefined()
  })
})

describe('#redirectTo', () => {
  test('Should redirect with a 303', () => {
    const h = {
      redirect: (address) => ({
        address,
        code(status) {
          return { address, status }
        }
      })
    }

    expect(redirectTo(h, '/admin')).toEqual({
      address: '/admin',
      status: statusCodes.seeOther
    })
  })
})
