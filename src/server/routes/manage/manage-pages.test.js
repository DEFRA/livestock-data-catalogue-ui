import { createServer } from '#/server/server.js'
import {
  isPageBuilt,
  linkToPage,
  linksFor,
  managePages
} from './manage-pages.js'
import { sections } from './manage-sections.js'

const managePrefix = '/manage/data-assets/{identifier}'
const addressPattern =
  /^[a-z]+(?:-[a-z]+)*(?:\/(?:[a-z]+(?:-[a-z]+)*|\{[A-Za-z]+\}))*$/
const pullRequestPattern = /^U\d{1,2}$/

describe('The registry of manage pages and the table of sections', () => {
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

  /** Every page the manage area can link to: the pages and the sections. */
  const everyPage = [...managePages, ...sections]

  test('Should have a GET route for every page and section that is built, so a link to it never leads to Page not found', () => {
    const routes = getRoutes()

    for (const { path } of everyPage.filter(({ isBuilt }) => isBuilt)) {
      expect(routes.has(`${managePrefix}/${path}`), path).toBe(true)
    }
  })

  test('Should have no route for a page or section that is not built, so it is switched on when the page is', () => {
    const routes = getRoutes()

    for (const { path } of everyPage.filter(({ isBuilt }) => !isBuilt)) {
      expect(routes.has(`${managePrefix}/${path}`), path).toBe(false)
    }
  })

  test('Should list every route a data asset has, in the pages or the sections', () => {
    const registered = new Set(everyPage.map(({ path }) => path))

    const routes = [...getRoutes()]
      .filter((path) => path.startsWith(`${managePrefix}/`))
      .map((path) => path.slice(managePrefix.length + 1))

    expect(routes.length).toBeGreaterThan(0)
    for (const path of routes) {
      expect(registered.has(path), path).toBe(true)
    }
  })

  test('Should list each page or section once, in lower case with hyphens, and name the plan item that builds it', () => {
    const paths = everyPage.map(({ path }) => path)

    expect(new Set(paths).size).toBe(paths.length)
    for (const { path, pullRequest } of everyPage) {
      expect(path).toMatch(addressPattern)
      expect(pullRequest).toMatch(pullRequestPattern)
    }
  })

  test('Should list a section only in the table of sections, so a section has one entry', () => {
    const pagePaths = new Set(managePages.map(({ path }) => path))

    for (const { path } of sections) {
      expect(pagePaths.has(path), path).toBe(false)
    }
  })

  test('Should give a summary to every section that is built, and to none that is not', () => {
    for (const section of sections) {
      expect(section.summary !== undefined, section.path).toBe(section.isBuilt)
    }
  })

  test('Should have built the pages of this pull request, and none of a later one', () => {
    const built = everyPage
      .filter(({ isBuilt }) => isBuilt)
      .map(({ pullRequest }) => pullRequest)

    expect(new Set(built)).toEqual(
      new Set(['U14', 'U15', 'U16', 'U17', 'U18', 'U19', 'U20', 'U21'])
    )
  })
})

describe('#isPageBuilt, #linkToPage and #linksFor', () => {
  const pages = [
    { path: 'about/title', isBuilt: false, pullRequest: 'U15' },
    { path: 'review/record', isBuilt: true, pullRequest: 'U20' }
  ]
  const sectionTable = [
    { path: 'about', isBuilt: true },
    { path: 'distributions', isBuilt: false }
  ]

  test('Should say whether a page or a section summary is built', () => {
    expect(isPageBuilt('review/record', pages, sectionTable)).toBe(true)
    expect(isPageBuilt('about', pages, sectionTable)).toBe(true)
    expect(isPageBuilt('about/title', pages, sectionTable)).toBe(false)
    expect(isPageBuilt('distributions', pages, sectionTable)).toBe(false)
    expect(isPageBuilt('not-a-page', pages, sectionTable)).toBe(false)
  })

  test('Should give the address of a built page or section, and nothing for one that is not', () => {
    expect(linkToPage('DA11111', 'about', pages, sectionTable)).toBe(
      '/manage/data-assets/DA11111/about'
    )
    expect(linkToPage('DA11111', 'review/record', pages, sectionTable)).toBe(
      '/manage/data-assets/DA11111/review/record'
    )
    expect(linkToPage('DA11111', 'about/title', pages, sectionTable)).toBeNull()
    expect(
      linkToPage('DA11111', 'distributions', pages, sectionTable)
    ).toBeNull()
    expect(linkToPage('DA11111', 'not-a-page', pages, sectionTable)).toBeNull()
  })

  test('Should refuse an identifier that is not one, so nothing else becomes part of an address', () => {
    expect(() => linkToPage('../x', 'about', pages, sectionTable)).toThrow(
      TypeError
    )
  })

  test('Should make a function for one data asset', () => {
    const linkTo = linksFor('DA11111', pages, sectionTable)

    expect(linkTo('about')).toBe('/manage/data-assets/DA11111/about')
    expect(linkTo('about/title')).toBeNull()
  })

  describe('A page about something inside the data asset', () => {
    const itemId = '00000000-0000-4000-8000-000000000701'
    const itemPages = [
      {
        path: 'responsibility/assignments/{assignmentId}/end',
        isBuilt: true,
        pullRequest: 'U16'
      },
      {
        path: 'responsibility/assignments/{assignmentId}/withdraw',
        isBuilt: false,
        pullRequest: 'U16'
      }
    ]
    const endPath = 'responsibility/assignments/{assignmentId}/end'

    test('Should put the ID in the address', () => {
      expect(
        linkToPage('DA11111', endPath, itemPages, sectionTable, {
          assignmentId: itemId
        })
      ).toBe(
        `/manage/data-assets/DA11111/responsibility/assignments/${itemId}/end`
      )
      expect(
        linksFor(
          'DA11111',
          itemPages,
          sectionTable
        )(endPath, {
          assignmentId: itemId
        })
      ).toBe(
        `/manage/data-assets/DA11111/responsibility/assignments/${itemId}/end`
      )
    })

    test('Should give nothing for a page that is not built, whatever the ID', () => {
      expect(
        linkToPage(
          'DA11111',
          'responsibility/assignments/{assignmentId}/withdraw',
          itemPages,
          sectionTable,
          { assignmentId: itemId }
        )
      ).toBeNull()
    })

    test.each([
      ['no ID', {}],
      ['an ID that is not a UUID', { assignmentId: '../x' }],
      ['an ID that is not text', { assignmentId: 7 }],
      ['an ID for another name', { custodianId: itemId }]
    ])(
      'Should refuse %s, so nothing else becomes part of an address',
      (_name, params) => {
        expect(() =>
          linkToPage('DA11111', endPath, itemPages, sectionTable, params)
        ).toThrow(TypeError)
      }
    )
  })

  test('Should use the real registry and table when none is given', () => {
    expect(linksFor('DA11111')('about')).toBe(
      '/manage/data-assets/DA11111/about'
    )
    expect(linksFor('DA11111')('preview')).toBe(
      '/manage/data-assets/DA11111/preview'
    )
    expect(linksFor('DA11111')('publish')).toBe(
      '/manage/data-assets/DA11111/publish'
    )
    expect(linksFor('DA11111')('published')).toBe(
      '/manage/data-assets/DA11111/published'
    )
    expect(linksFor('DA11111')('responsibility')).toBe(
      '/manage/data-assets/DA11111/responsibility'
    )
    expect(linksFor('DA11111')('distributions')).toBe(
      '/manage/data-assets/DA11111/distributions'
    )
    expect(linksFor('DA11111')('information-asset')).toBe(
      '/manage/data-assets/DA11111/information-asset'
    )
    expect(linksFor('DA11111')('related-resources')).toBe(
      '/manage/data-assets/DA11111/related-resources'
    )
  })
})
