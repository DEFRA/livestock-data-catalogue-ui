import { createServer } from '#/server/server.js'
import {
  requireAdministrator,
  requireDataSteward,
  requireManager
} from './manage-route.js'

/**
 * Every route under /manage/data-assets must have the manager check that
 * `managerOptions` and `dataAssetOptions` add, the administrator check that
 * `assignRolesOptions` adds, or the data steward check that `createOptions`
 * adds, so a new manage page can't be built without one. Hapi keeps the check
 * as a function in the route's `onPostAuth` extensions, wrapped, so it is found
 * by its source, which is the check's own.
 */

const managePrefix = '/manage/data-assets'
const checkSources = [
  requireManager,
  requireAdministrator,
  requireDataSteward
].map(({ method }) => method.toString())

function isManageRoute({ path }) {
  return path === managePrefix || path.startsWith(`${managePrefix}/`)
}

function hasCheck(route) {
  return (route.settings.ext?.onPostAuth ?? [])
    .flatMap(({ method }) => [method].flat())
    .some((method) => checkSources.includes(method.toString()))
}

describe('The manage routes', () => {
  let server

  beforeAll(async () => {
    server = await createServer()
    await server.initialize()
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  test('Should all have the manager check or the data steward check', () => {
    const unprotected = server
      .table()
      .filter(isManageRoute)
      .filter((route) => !hasCheck(route))
      .map(({ method, path }) => `${method.toUpperCase()} ${path}`)

    expect(unprotected).toEqual([])
  })

  test('Should include the pages of every group, so the check above looks at them', () => {
    const routes = server.table().filter(isManageRoute)
    const has = (method, path) =>
      routes.some((route) => route.method === method && route.path === path)

    expect(has('get', '/manage/data-assets')).toBe(true)
    expect(has('get', '/manage/data-assets/create')).toBe(true)
    expect(has('post', '/manage/data-assets/create')).toBe(true)
  })

  test('Should give the create pages the data steward check, which an administrator alone does not pass', () => {
    const create = server
      .table()
      .filter(({ path }) => path === '/manage/data-assets/create')

    expect(create.length).toBeGreaterThan(0)
    for (const route of create) {
      const [check] = route.settings.ext.onPostAuth.flatMap(({ method }) =>
        [method].flat()
      )
      expect(check.toString()).toBe(requireDataSteward.method.toString())
    }
  })
})
