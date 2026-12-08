import { createServer } from '#/server/server.js'
import { requireAdministrator } from './admin-route.js'

/**
 * Every route under /admin must have the administrator check that
 * `adminOptions` adds, so a new administration page can't be built without
 * it. Hapi keeps the check as a function in the route's `onPostAuth`
 * extensions, wrapped, so it is found by its source, which is the check's own.
 */

const adminPrefix = '/admin'
const checkSource = requireAdministrator.method.toString()

function isAdminRoute({ path }) {
  return path === adminPrefix || path.startsWith(`${adminPrefix}/`)
}

function hasAdministratorCheck(route) {
  return (route.settings.ext?.onPostAuth ?? [])
    .flatMap(({ method }) => [method].flat())
    .some((method) => method.toString() === checkSource)
}

/**
 * @param {{ method: string, path: string, settings: object }[]} table
 * @returns {string[]} the administration routes with no administrator check
 */
function unprotectedAdminRoutes(table) {
  return table
    .filter(isAdminRoute)
    .filter((route) => !hasAdministratorCheck(route))
    .map(({ method, path }) => `${method.toUpperCase()} ${path}`)
}

describe('The administration routes', () => {
  let server

  beforeAll(async () => {
    server = await createServer()
    await server.initialize()
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  test('Should all have the administrator check', () => {
    expect(unprotectedAdminRoutes(server.table())).toEqual([])
  })

  test('Should include the pages of every group, so the check above looks at them', () => {
    const routes = server.table().filter(isAdminRoute)
    const has = (method, path) =>
      routes.some((route) => route.method === method && route.path === path)

    expect(routes.length).toBeGreaterThan(50)
    expect(has('get', '/admin')).toBe(true)
    expect(has('post', '/admin/organisations/add')).toBe(true)
    expect(has('post', '/admin/delivery-groups/add')).toBe(true)
    expect(has('get', '/admin/reference-lists/{list}')).toBe(true)
    expect(has('post', '/admin/people/find')).toBe(true)
  })

  test('Should be found by the check even when it is the only extension, and not when it is missing or another is there', () => {
    const route = (path, onPostAuth) => ({
      method: 'get',
      path,
      settings: { ext: onPostAuth ? { onPostAuth } : {} }
    })
    const check = { method: [requireAdministrator.method] }
    const other = { method: [() => 'something else'] }

    expect(
      unprotectedAdminRoutes([
        route('/admin/a', [check]),
        route('/admin/b'),
        route('/admin/c', [other]),
        route('/admin', [other, check]),
        route('/administrators'),
        route('/privacy')
      ])
    ).toEqual(['GET /admin/b', 'GET /admin/c'])
  })
})
