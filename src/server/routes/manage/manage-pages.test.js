import { createServer } from '#/server/server.js'
import {
  isPageBuilt,
  linkToPage,
  linksFor,
  managePages
} from './manage-pages.js'
import { sections } from './manage-sections.js'
import { sectionPages } from './sections/section-pages.js'

const managePrefix = '/manage/data-assets/{identifier}'
const addressPattern = /^[a-z]+(?:-[a-z]+)*(?:\/[a-z]+(?:-[a-z]+)*)*$/

describe('The registry of manage pages', () => {
  let server

  beforeAll(async () => {
    server = await createServer()
    await server.initialize()
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  function getRoutes() {
    return new Set(
      server
        .table()
        .filter(({ method }) => method === 'get')
        .map(({ path }) => path)
    )
  }

  test('Should have a GET route for every page that is built, so a link to it never leads to Page not found', () => {
    const routes = getRoutes()

    for (const { path } of managePages.filter(({ isBuilt }) => isBuilt)) {
      expect(routes.has(`${managePrefix}/${path}`), path).toBe(true)
    }
  })

  test('Should have no route for a page that is not built, so the registry is switched on when the page is', () => {
    const routes = getRoutes()

    for (const { path } of managePages.filter(({ isBuilt }) => !isBuilt)) {
      expect(routes.has(`${managePrefix}/${path}`), path).toBe(false)
    }
  })

  test('Should have a manage page route that is in the registry, for every route a data asset has', () => {
    const registered = new Set(managePages.map(({ path }) => path))

    const routes = [...getRoutes()]
      .filter((path) => path.startsWith(`${managePrefix}/`))
      .map((path) => path.slice(managePrefix.length + 1))

    expect(routes.length).toBeGreaterThan(0)
    for (const path of routes) {
      expect(registered.has(path), path).toBe(true)
    }
  })

  test('Should list each page once, in lower case with hyphens, and name the plan item that builds it', () => {
    const paths = managePages.map(({ path }) => path)

    expect(new Set(paths).size).toBe(paths.length)
    for (const { path, pullRequest } of managePages) {
      expect(path).toMatch(addressPattern)
      expect(pullRequest).toMatch(/^U\d{1,2}$/)
    }
  })

  test('Should list every section, so a task list can ask whether its summary is built', () => {
    const paths = new Set(managePages.map(({ path }) => path))

    for (const { path } of sections) {
      expect(paths.has(path), path).toBe(true)
    }
  })

  test('Should have a summary for every section that is built, and for none that is not', () => {
    for (const { path } of sections) {
      expect(sectionPages.has(path), path).toBe(isPageBuilt(path))
    }
  })

  test('Should have built the pages of this pull request, and none of a later one', () => {
    const built = managePages
      .filter(({ isBuilt }) => isBuilt)
      .map(({ pullRequest }) => pullRequest)

    expect(new Set(built)).toEqual(new Set(['U14']))
  })
})

describe('#isPageBuilt, #linkToPage and #linksFor', () => {
  const pages = [
    { path: 'about', isBuilt: true, pullRequest: 'U14' },
    { path: 'about/title', isBuilt: false, pullRequest: 'U15' },
    { path: 'review/record', isBuilt: true, pullRequest: 'U20' }
  ]

  test('Should say whether a page is built', () => {
    expect(isPageBuilt('about', pages)).toBe(true)
    expect(isPageBuilt('about/title', pages)).toBe(false)
    expect(isPageBuilt('not-a-page', pages)).toBe(false)
  })

  test('Should give the address of a built page, and nothing for a page that is not', () => {
    expect(linkToPage('DA11111', 'about', pages)).toBe(
      '/manage/data-assets/DA11111/about'
    )
    expect(linkToPage('DA11111', 'review/record', pages)).toBe(
      '/manage/data-assets/DA11111/review/record'
    )
    expect(linkToPage('DA11111', 'about/title', pages)).toBeNull()
    expect(linkToPage('DA11111', 'not-a-page', pages)).toBeNull()
  })

  test('Should refuse an identifier that is not one, so nothing else becomes part of an address', () => {
    expect(() => linkToPage('../x', 'about', pages)).toThrow(TypeError)
  })

  test('Should make a function for one data asset', () => {
    const linkTo = linksFor('DA11111', pages)

    expect(linkTo('about')).toBe('/manage/data-assets/DA11111/about')
    expect(linkTo('about/title')).toBeNull()
  })

  test('Should use the real registry when none is given', () => {
    expect(linksFor('DA11111')('about')).toBe(
      '/manage/data-assets/DA11111/about'
    )
    expect(linksFor('DA11111')('publish')).toBeNull()
  })
})
