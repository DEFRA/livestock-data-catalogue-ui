import { createServer } from '#/server/server.js'
import { authPaths } from '#/server/common/constants/auth-paths.js'

const exceptions = new Map([[authPaths.staySignedIn, 'a script, not a form']])

describe('The POST routes, for the page shown when a form is posted after the session ended', () => {
  let server

  beforeAll(async () => {
    server = await createServer()
    await server.initialize()
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  function routes(method) {
    return server.table().filter((route) => route.method === method)
  }

  test('has a GET route at the same path as every POST route, so "Sign in" returns to a page', () => {
    const getPaths = new Set(routes('get').map(({ path }) => path))
    const postPaths = routes('post').map(({ path }) => path)

    const withoutAPage = postPaths.filter(
      (path) => !getPaths.has(path) && !exceptions.has(path)
    )

    expect(postPaths.length).toBeGreaterThan(10)
    expect(withoutAPage).toEqual([])
  })

  test('lists only exceptions that are POST routes with no GET, so the list does not go stale', () => {
    const getPaths = new Set(routes('get').map(({ path }) => path))
    const postPaths = new Set(routes('post').map(({ path }) => path))

    for (const path of exceptions.keys()) {
      expect(postPaths.has(path), `${path} is a POST route`).toBe(true)
      expect(getPaths.has(path), `${path} has no GET route`).toBe(false)
    }
  })
})
