import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'

/**
 * The manage pages and the administration pages share their form pieces in
 * src/server/common/, and neither imports from the other, so a change to one
 * area can't break the other.
 */

const root = path.resolve('src/server/routes')
const aliasPrefix = '#/'
const importPattern = /from\s+['"]([^'"]+)['"]/g

function filesIn(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(directory, entry.name)
    return entry.isDirectory() ? filesIn(full) : [full]
  })
}

/** Where an import goes, as a path, or null for a package. */
function targetOf(file, source) {
  if (source.startsWith(aliasPrefix)) {
    return path.resolve('src', source.slice(aliasPrefix.length))
  }
  return source.startsWith('.')
    ? path.resolve(path.dirname(file), source)
    : null
}

/** The imports of the files of one area that go into another. */
function importsInto(area, other) {
  const otherRoot = path.join(root, other) + path.sep

  return filesIn(path.join(root, area))
    .filter((file) => file.endsWith('.js'))
    .flatMap((file) =>
      [...readFileSync(file, 'utf8').matchAll(importPattern)]
        .map(([, source]) => targetOf(file, source))
        .filter((target) => target?.startsWith(otherRoot))
        .map(
          (target) =>
            `${path.relative(root, file)} imports ${path.relative(root, target)}`
        )
    )
}

describe('The manage and administration pages', () => {
  test('Should have no import from the administration pages in the manage pages', () => {
    expect(importsInto('manage', 'admin')).toEqual([])
  })

  test('Should have no import from the manage pages in the administration pages', () => {
    expect(importsInto('admin', 'manage')).toEqual([])
  })

  test('Should find the imports of an area into itself, so the checks above can fail', () => {
    expect(importsInto('manage', 'manage').length).toBeGreaterThan(0)
  })
})
